import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, makeId } from '../db/db-test-helpers';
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
import { recoverOrphanedWorkspaceRuns } from '@/lib/workspace-run/workspace-run-recovery';
import type { IsoDateString, UUIDv7 } from '@/types';

const workspaceId = makeId(1);
const skillId = makeId(2);
let idCounter = 100;
function nextId(): UUIDv7 { return makeId(++idCounter); }
const FIXED_NOW = '2026-03-28T12:00:00.000Z' as IsoDateString;

describe('recoverOrphanedWorkspaceRuns', () => {
  let db: AppDatabase;
  let runRepo: DexieWorkspaceRunRepository;
  let checkpointRepo: DexieWorkspaceRunCheckpointRepository;
  let eventRepo: DexieWorkspaceRunEventRepository;
  let inputRepo: DexieUserInputRequestRepository;
  let bridgeJobRepo: DexieBridgeJobRefRepository;
  let lifecycle: WorkspaceRunLifecycleService;

  beforeEach(() => {
    idCounter = 100;
    db = new AppDatabase(uniqueDbName());
    runRepo = new DexieWorkspaceRunRepository(db.workspaceRuns);
    checkpointRepo = new DexieWorkspaceRunCheckpointRepository(db.workspaceRunCheckpoints);
    eventRepo = new DexieWorkspaceRunEventRepository(db.workspaceRunEvents);
    inputRepo = new DexieUserInputRequestRepository(db.userInputRequests);
    bridgeJobRepo = new DexieBridgeJobRefRepository(db.bridgeJobRefs);
    lifecycle = createWorkspaceRunLifecycleService({
      runRepo, checkpointRepo, eventRepo, inputRepo, bridgeJobRepo,
      generateId: nextId,
      now: () => FIXED_NOW,
    });
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('marks running workspace runs as recovering with dirty flag', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');

    const summary = await recoverOrphanedWorkspaceRuns({
      runRepo, inputRepo, checkpointRepo, lifecycle, now: () => FIXED_NOW,
    });

    expect(summary.inspectedRuns).toBe(1);
    expect(summary.markedRecovering).toContain(run.id);
    const updated = await runRepo.get(run.id);
    expect(updated!.status).toBe('recovering');
    expect(updated!.recovery.dirty).toBe(true);
  });

  it('marks waiting_bridge_job runs as recovering', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await lifecycle.trackBridgeJob(run.id, {
      bridgeRunId: 'br-1',
      kind: 'command',
      requestId: 'req-1',
      command: 'npm install',
    });

    const summary = await recoverOrphanedWorkspaceRuns({
      runRepo, inputRepo, checkpointRepo, lifecycle, now: () => FIXED_NOW,
    });

    expect(summary.markedRecovering).toContain(run.id);
    const updated = await runRepo.get(run.id);
    expect(updated!.status).toBe('recovering');
  });

  it('skips paused runs', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await lifecycle.transitionTo(run.id, 'paused', 'user paused');

    const summary = await recoverOrphanedWorkspaceRuns({
      runRepo, inputRepo, checkpointRepo, lifecycle, now: () => FIXED_NOW,
    });

    expect(summary.skippedPaused).toContain(run.id);
    expect(summary.markedRecovering).not.toContain(run.id);
    const updated = await runRepo.get(run.id);
    expect(updated!.status).toBe('paused');
  });

  it('skips terminal runs', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await lifecycle.markCompleted(run.id);

    const summary = await recoverOrphanedWorkspaceRuns({
      runRepo, inputRepo, checkpointRepo, lifecycle, now: () => FIXED_NOW,
    });

    expect(summary.inspectedRuns).toBe(0);
  });

  it('stale waiting_approval runs are marked recoverable', async () => {
    const oldTime = '2026-03-26T10:00:00.000Z' as IsoDateString;
    const oldLifecycle = createWorkspaceRunLifecycleService({
      runRepo, checkpointRepo, eventRepo, inputRepo, bridgeJobRepo,
      generateId: nextId,
      now: () => oldTime,
    });

    const run = await oldLifecycle.startRun(workspaceId, skillId);
    await oldLifecycle.transitionTo(run.id, 'running');
    await oldLifecycle.transitionTo(run.id, 'waiting_approval', 'needs approval');

    const summary = await recoverOrphanedWorkspaceRuns({
      runRepo, inputRepo, checkpointRepo, lifecycle, now: () => FIXED_NOW,
    });

    expect(summary.markedRecovering).toContain(run.id);
  });

  it('recent waiting_approval runs are not recovered', async () => {
    const recentTime = '2026-03-28T11:50:00.000Z' as IsoDateString;
    const recentLifecycle = createWorkspaceRunLifecycleService({
      runRepo, checkpointRepo, eventRepo, inputRepo, bridgeJobRepo,
      generateId: nextId,
      now: () => recentTime,
    });

    const run = await recentLifecycle.startRun(workspaceId, skillId);
    await recentLifecycle.transitionTo(run.id, 'running');
    await recentLifecycle.transitionTo(run.id, 'waiting_approval', 'needs approval');

    const summary = await recoverOrphanedWorkspaceRuns({
      runRepo, inputRepo, checkpointRepo, lifecycle, now: () => FIXED_NOW,
    });

    expect(summary.markedRecovering).not.toContain(run.id);
    const updated = await runRepo.get(run.id);
    expect(updated!.status).toBe('waiting_approval');
  });

  it('already recovering runs are skipped', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await lifecycle.markRecoverable(run.id, { dirty: true });

    const summary = await recoverOrphanedWorkspaceRuns({
      runRepo, inputRepo, checkpointRepo, lifecycle, now: () => FIXED_NOW,
    });

    expect(summary.markedRecovering).not.toContain(run.id);
    expect(summary.inspectedRuns).toBe(1);
  });
});
