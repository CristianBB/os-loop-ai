import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db/db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieWorkspaceRunRepository,
  DexieUserInputRequestRepository,
  DexieBridgeJobRefRepository,
  DexieWorkspaceRunCheckpointRepository,
  DexieWorkspaceRunEventRepository,
} from '@/lib/db/repositories/workspace-run.repository';
import {
  createWorkspaceRunLifecycleService,
  type WorkspaceRunLifecycleService,
} from '@/lib/workspace-run/workspace-run-lifecycle.service';
import type { IsoDateString, UUIDv7 } from '@/types';

const workspaceId = makeId(1);
const skillId = makeId(2);
let idCounter = 100;

function nextId(): UUIDv7 {
  return makeId(++idCounter);
}

describe('Review-Required Flow', () => {
  let db: AppDatabase;
  let runRepo: DexieWorkspaceRunRepository;
  let checkpointRepo: DexieWorkspaceRunCheckpointRepository;
  let eventRepo: DexieWorkspaceRunEventRepository;
  let inputRepo: DexieUserInputRequestRepository;
  let bridgeJobRepo: DexieBridgeJobRefRepository;
  let service: WorkspaceRunLifecycleService;

  beforeEach(() => {
    idCounter = 100;
    db = new AppDatabase(uniqueDbName());
    runRepo = new DexieWorkspaceRunRepository(db.workspaceRuns);
    checkpointRepo = new DexieWorkspaceRunCheckpointRepository(db.workspaceRunCheckpoints);
    eventRepo = new DexieWorkspaceRunEventRepository(db.workspaceRunEvents);
    inputRepo = new DexieUserInputRequestRepository(db.userInputRequests);
    bridgeJobRepo = new DexieBridgeJobRefRepository(db.bridgeJobRefs);
    service = createWorkspaceRunLifecycleService({
      runRepo,
      checkpointRepo,
      eventRepo,
      inputRepo,
      bridgeJobRepo,
      generateId: nextId,
      now: () => ts,
    });
  });

  afterEach(async () => {
    await db.delete();
  });

  it('dirty failed run gets reviewRequired=true automatically', async () => {
    const run = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run.id, 'running');
    await service.markRecoverable(run.id, { dirty: true });
    await service.markFailed(run.id, 'partial execution');

    const loaded = await runRepo.get(run.id);
    expect(loaded!.recovery.dirty).toBe(true);
    expect(loaded!.recovery.reviewRequired).toBe(true);
  });

  it('clean completion does NOT set reviewRequired', async () => {
    const run = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run.id, 'running');
    await service.markCompleted(run.id);

    const loaded = await runRepo.get(run.id);
    expect(loaded!.recovery.dirty).toBe(false);
    expect(loaded!.recovery.reviewRequired).toBe(false);
  });

  it('startRun is blocked when workspace has unresolved dirty run', async () => {
    // Create and fail a dirty run
    const run1 = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run1.id, 'running');
    await service.markRecoverable(run1.id, { dirty: true });
    await service.markFailed(run1.id, 'crashed');

    // Attempting to start a new run should fail
    await expect(service.startRun(workspaceId, skillId)).rejects.toThrow(
      'unresolved dirty state',
    );
  });

  it('acknowledgeReviewRequired clears state and unblocks new run', async () => {
    const run1 = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run1.id, 'running');
    await service.markRecoverable(run1.id, { dirty: true });
    await service.markFailed(run1.id, 'crashed');

    // Acknowledge
    await service.acknowledgeReviewRequired(run1.id);

    const loaded = await runRepo.get(run1.id);
    expect(loaded!.recovery.dirty).toBe(false);
    expect(loaded!.recovery.reviewRequired).toBe(false);

    // Should now be able to start a new run
    const run2 = await service.startRun(workspaceId, skillId);
    expect(run2.status).toBe('queued');
  });

  it('discardDirtyState clears state and unblocks new run', async () => {
    const run1 = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run1.id, 'running');
    await service.markRecoverable(run1.id, { dirty: true });
    await service.markFailed(run1.id, 'crashed');

    await service.discardDirtyState(run1.id);

    const loaded = await runRepo.get(run1.id);
    expect(loaded!.recovery.dirty).toBe(false);
    expect(loaded!.recovery.reviewRequired).toBe(false);

    const run2 = await service.startRun(workspaceId, skillId);
    expect(run2.status).toBe('queued');
  });

  it('retryFromCheckpoint creates new run from checkpoint and clears old', async () => {
    const run1 = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run1.id, 'running');
    await service.updateProgress(run1.id, { phase: 'analysis', step: 'step-2' });
    const checkpoint = await service.createCheckpoint(run1.id);
    await service.markRecoverable(run1.id, { dirty: true });
    await service.markFailed(run1.id, 'interrupted');

    const newRun = await service.retryFromCheckpoint(run1.id);

    expect(newRun.currentPhase).toBe('analysis');
    expect(newRun.currentStep).toBe('step-2');
    expect(newRun.recovery.checkpointId).toBe(checkpoint.id);
    expect(newRun.status).toBe('queued');

    // Old run should have reviewRequired cleared
    const oldLoaded = await runRepo.get(run1.id);
    expect(oldLoaded!.recovery.dirty).toBe(false);
    expect(oldLoaded!.recovery.reviewRequired).toBe(false);
  });

  it('retryFromCheckpoint fails if no checkpoint exists', async () => {
    const run1 = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run1.id, 'running');
    await service.markRecoverable(run1.id, { dirty: true });
    await service.markFailed(run1.id, 'interrupted');

    await expect(service.retryFromCheckpoint(run1.id)).rejects.toThrow(
      'No checkpoint available',
    );
  });

  it('dirty cancelled run gets reviewRequired=true', async () => {
    const run = await service.startRun(workspaceId, skillId);
    await service.transitionTo(run.id, 'running');
    await service.markRecoverable(run.id, { dirty: true });
    await service.markCancelled(run.id);

    const loaded = await runRepo.get(run.id);
    expect(loaded!.recovery.dirty).toBe(true);
    expect(loaded!.recovery.reviewRequired).toBe(true);
  });
});
