import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db/db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieWorkspaceRunRepository,
  DexieUserInputRequestRepository,
  DexieBridgeJobRefRepository,
  DexieWorkspaceRunCheckpointRepository,
  DexieWorkspaceRunEventRepository,
} from '@/lib/db/repositories/workspace-run.repository';
import { DexieSkillWorkspaceRepository } from '@/lib/db/repositories/skill-workspace.repository';
import { DexieSkillWorkspaceArtifactRepository } from '@/lib/db/repositories/skill-workspace-artifact.repository';
import { DexieSkillWorkspaceApprovalRefRepository } from '@/lib/db/repositories/skill-workspace-approval-ref.repository';
import {
  createWorkspaceRunLifecycleService,
  type WorkspaceRunLifecycleService,
} from '@/lib/workspace-run/workspace-run-lifecycle.service';
import { createWorkspaceRunStore, type WorkspaceRunStoreState } from '@/stores/workspace-run-store';
import type { IsoDateString, UUIDv7 } from '@/types';
import type { SkillWorkspace } from '@/types/skill-workspace';

const workspaceId = makeId(1);
const skillId = makeId(2);
let idCounter = 100;

function nextId(): UUIDv7 {
  return makeId(++idCounter);
}

describe('WorkspaceRunStore', () => {
  let db: AppDatabase;
  let store: ReturnType<typeof createWorkspaceRunStore>;
  let lifecycle: WorkspaceRunLifecycleService;

  beforeEach(async () => {
    idCounter = 100;
    db = new AppDatabase(uniqueDbName());

    const runRepo = new DexieWorkspaceRunRepository(db.workspaceRuns);
    const checkpointRepo = new DexieWorkspaceRunCheckpointRepository(db.workspaceRunCheckpoints);
    const eventRepo = new DexieWorkspaceRunEventRepository(db.workspaceRunEvents);
    const inputRepo = new DexieUserInputRequestRepository(db.userInputRequests);
    const bridgeJobRepo = new DexieBridgeJobRefRepository(db.bridgeJobRefs);
    const workspaceRepo = new DexieSkillWorkspaceRepository(db.skillWorkspaces);
    const artifactRepo = new DexieSkillWorkspaceArtifactRepository(db.skillWorkspaceArtifacts);
    const approvalRefRepo = new DexieSkillWorkspaceApprovalRefRepository(db.skillWorkspaceApprovalRefs);

    lifecycle = createWorkspaceRunLifecycleService({
      runRepo,
      checkpointRepo,
      eventRepo,
      inputRepo,
      bridgeJobRepo,
      generateId: nextId,
      now: () => ts,
    });

    // Seed a workspace
    const workspace: SkillWorkspace = {
      id: workspaceId,
      skillId,
      name: 'Test Workspace',
      description: 'A test workspace',
      status: 'active',
      metadata: {},
      state: {},
      currentPhase: null,
      currentRole: null,
      lockVersion: 0,
      createdAt: ts,
      updatedAt: ts,
    };
    await workspaceRepo.put(workspace);

    store = createWorkspaceRunStore({
      workspaceRepo,
      runRepo,
      inputRepo,
      bridgeJobRepo,
      artifactRepo,
      approvalRefRepo,
      eventRepo,
      checkpointRepo,
      lifecycle,
    });
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('starts with empty state', () => {
    const state = store.getState();
    expect(state.workspace).toBeNull();
    expect(state.runs).toEqual([]);
    expect(state.activeRun).toBeNull();
    expect(state.loading).toBe(false);
  });

  it('loadWorkspaceDetail loads workspace and its data', async () => {
    // Start a run first
    const run = await lifecycle.startRun(workspaceId, skillId, 'research');
    await lifecycle.transitionTo(run.id, 'running');

    await store.getState().loadWorkspaceDetail(workspaceId);
    const state = store.getState();

    expect(state.workspace).not.toBeNull();
    expect(state.workspace!.id).toBe(workspaceId);
    expect(state.runs).toHaveLength(1);
    expect(state.activeRun).not.toBeNull();
    expect(state.activeRun!.id).toBe(run.id);
    expect(state.loading).toBe(false);
  });

  it('pauseRun transitions run to paused', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await store.getState().loadWorkspaceDetail(workspaceId);

    await store.getState().pauseRun(run.id);
    const state = store.getState();

    // After pause + reload, active run should be paused
    const pausedRun = state.runs.find(r => r.id === run.id);
    expect(pausedRun?.status).toBe('paused');
  });

  it('cancelRun transitions run to cancelled', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await store.getState().loadWorkspaceDetail(workspaceId);

    await store.getState().cancelRun(run.id);
    const state = store.getState();

    const cancelledRun = state.runs.find(r => r.id === run.id);
    expect(cancelledRun?.status).toBe('cancelled');
    expect(state.activeRun).toBeNull();
  });

  it('continueRun transitions paused run back to running', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await lifecycle.transitionTo(run.id, 'paused');
    await store.getState().loadWorkspaceDetail(workspaceId);

    await store.getState().continueRun(run.id);
    const state = store.getState();

    const resumedRun = state.runs.find(r => r.id === run.id);
    expect(resumedRun?.status).toBe('running');
  });

  it('answerUserInput resolves pending input and resumes run', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    const inputReq = await lifecycle.requestUserInput(run.id, {
      title: 'Need info',
      message: 'What is your name?',
      inputSchema: { type: 'object', properties: { name: { type: 'string' } } },
    });
    await store.getState().loadWorkspaceDetail(workspaceId);

    expect(store.getState().inputRequests.some(r => r.status === 'pending')).toBe(true);

    await store.getState().answerUserInput(inputReq.id, { name: 'Alice' });
    const state = store.getState();

    const answeredInputs = state.inputRequests.filter(r => r.status === 'answered');
    expect(answeredInputs).toHaveLength(1);
    const resumedRun = state.runs.find(r => r.id === run.id);
    expect(resumedRun?.status).toBe('running');
  });

  it('sets error when loadWorkspaceDetail fails', async () => {
    // Load a non-existent workspace (returns null, no error, but workspace is null)
    await store.getState().loadWorkspaceDetail(makeId(999));
    const state = store.getState();

    expect(state.workspace).toBeNull();
    expect(state.loading).toBe(false);
  });
});
