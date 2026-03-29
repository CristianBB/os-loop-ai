import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, ts2, makeId } from '../db/db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieWorkspaceRunRepository,
  DexieUserInputRequestRepository,
  DexieBridgeJobRefRepository,
  DexieWorkspaceRunCheckpointRepository,
  DexieWorkspaceRunEventRepository,
} from '@/lib/db/repositories/workspace-run.repository';
import type { IsoDateString, UUIDv7 } from '@/types';
import type {
  WorkspaceRun,
  UserInputRequest,
  BridgeJobRef,
  WorkspaceRunCheckpoint,
  WorkspaceRunEvent,
} from '@/types/workspace-run';

const workspaceId = makeId(1);
const skillId = makeId(2);
const runId = makeId(10);

function makeRun(overrides: Partial<WorkspaceRun> = {}): WorkspaceRun {
  return {
    id: makeId(100),
    workspaceId,
    skillId,
    status: 'queued',
    startedAt: ts,
    completedAt: null,
    currentPhase: null,
    currentRole: null,
    currentStep: null,
    progress: { percent: null, message: null },
    waitingFor: { kind: 'none', refId: null, prompt: null },
    recovery: { checkpointId: null, recoverable: false, dirty: false, lastRecoveryError: null },
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

describe('WorkspaceRun repositories', () => {
  let db: AppDatabase;
  let runRepo: DexieWorkspaceRunRepository;
  let inputRepo: DexieUserInputRequestRepository;
  let bridgeRepo: DexieBridgeJobRefRepository;
  let checkpointRepo: DexieWorkspaceRunCheckpointRepository;
  let eventRepo: DexieWorkspaceRunEventRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    runRepo = new DexieWorkspaceRunRepository(db.workspaceRuns);
    inputRepo = new DexieUserInputRequestRepository(db.userInputRequests);
    bridgeRepo = new DexieBridgeJobRefRepository(db.bridgeJobRefs);
    checkpointRepo = new DexieWorkspaceRunCheckpointRepository(db.workspaceRunCheckpoints);
    eventRepo = new DexieWorkspaceRunEventRepository(db.workspaceRunEvents);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  describe('WorkspaceRunRepository', () => {
    it('create and get a WorkspaceRun', async () => {
      const run = makeRun();
      await runRepo.put(run);
      const fetched = await runRepo.get(run.id);
      expect(fetched).toBeDefined();
      expect(fetched!.id).toBe(run.id);
      expect(fetched!.status).toBe('queued');
      expect(fetched!.progress).toEqual({ percent: null, message: null });
    });

    it('getAll returns all runs', async () => {
      await runRepo.put(makeRun({ id: makeId(101) }));
      await runRepo.put(makeRun({ id: makeId(102) }));
      const all = await runRepo.getAll();
      expect(all).toHaveLength(2);
    });

    it('listByWorkspace filters by workspaceId', async () => {
      const otherWs = makeId(99);
      await runRepo.put(makeRun({ id: makeId(101), workspaceId }));
      await runRepo.put(makeRun({ id: makeId(102), workspaceId: otherWs }));
      const results = await runRepo.listByWorkspace(workspaceId);
      expect(results).toHaveLength(1);
      expect(results[0].workspaceId).toBe(workspaceId);
    });

    it('listByStatus filters by status', async () => {
      await runRepo.put(makeRun({ id: makeId(101), status: 'running' }));
      await runRepo.put(makeRun({ id: makeId(102), status: 'completed' }));
      await runRepo.put(makeRun({ id: makeId(103), status: 'running' }));
      const running = await runRepo.listByStatus('running');
      expect(running).toHaveLength(2);
    });

    it('delete removes a run', async () => {
      const run = makeRun();
      await runRepo.put(run);
      await runRepo.delete(run.id);
      const fetched = await runRepo.get(run.id);
      expect(fetched).toBeUndefined();
    });

    it('listActive returns only non-terminal runs for a workspace', async () => {
      await runRepo.put(makeRun({ id: makeId(101), status: 'running' }));
      await runRepo.put(makeRun({ id: makeId(102), status: 'completed' }));
      await runRepo.put(makeRun({ id: makeId(103), status: 'waiting_bridge_job' }));
      await runRepo.put(makeRun({ id: makeId(104), status: 'failed' }));
      await runRepo.put(makeRun({ id: makeId(105), status: 'recovering' }));
      const active = await runRepo.listActive(workspaceId);
      expect(active).toHaveLength(3);
      const statuses = active.map(r => r.status).sort();
      expect(statuses).toEqual(['recovering', 'running', 'waiting_bridge_job']);
    });

    it('listActive excludes runs from other workspaces', async () => {
      await runRepo.put(makeRun({ id: makeId(101), status: 'running' }));
      await runRepo.put(makeRun({ id: makeId(102), status: 'running', workspaceId: makeId(99) }));
      const active = await runRepo.listActive(workspaceId);
      expect(active).toHaveLength(1);
    });

    it('getActiveByWorkspace returns first active run or undefined', async () => {
      const result1 = await runRepo.getActiveByWorkspace(workspaceId);
      expect(result1).toBeUndefined();

      await runRepo.put(makeRun({ id: makeId(101), status: 'running' }));
      const result2 = await runRepo.getActiveByWorkspace(workspaceId);
      expect(result2).toBeDefined();
      expect(result2!.status).toBe('running');
    });
  });

  describe('UserInputRequestRepository', () => {
    const makeInput = (overrides: Partial<UserInputRequest> = {}): UserInputRequest => ({
      id: makeId(200),
      workspaceId,
      runId,
      skillId,
      title: 'Confirm',
      message: 'Please confirm',
      inputSchema: { type: 'object' },
      status: 'pending',
      answeredAt: null,
      response: null,
      createdAt: ts,
      updatedAt: ts,
      ...overrides,
    });

    it('create and query by run', async () => {
      await inputRepo.put(makeInput({ id: makeId(201) }));
      await inputRepo.put(makeInput({ id: makeId(202), runId: makeId(11) }));
      const results = await inputRepo.listByRun(runId);
      expect(results).toHaveLength(1);
      expect(results[0].runId).toBe(runId);
    });

    it('listByWorkspace filters by workspaceId', async () => {
      await inputRepo.put(makeInput({ id: makeId(201) }));
      await inputRepo.put(makeInput({ id: makeId(202), workspaceId: makeId(99) }));
      const results = await inputRepo.listByWorkspace(workspaceId);
      expect(results).toHaveLength(1);
    });

    it('listPendingByRun returns only pending requests for a run', async () => {
      await inputRepo.put(makeInput({ id: makeId(201), status: 'pending' }));
      await inputRepo.put(makeInput({ id: makeId(202), status: 'answered' }));
      await inputRepo.put(makeInput({ id: makeId(203), status: 'pending', runId: makeId(11) }));
      const pending = await inputRepo.listPendingByRun(runId);
      expect(pending).toHaveLength(1);
      expect(pending[0].status).toBe('pending');
    });
  });

  describe('BridgeJobRefRepository', () => {
    const makeBridge = (overrides: Partial<BridgeJobRef> = {}): BridgeJobRef => ({
      id: makeId(300),
      workspaceId,
      runId,
      skillId,
      bridgeRunId: 'bridge-1',
      kind: 'command',
      status: 'queued',
      requestId: 'req-1',
      summary: { command: 'npm install', toolId: null },
      createdAt: ts,
      updatedAt: ts,
      ...overrides,
    });

    it('create and query by run', async () => {
      await bridgeRepo.put(makeBridge({ id: makeId(301) }));
      await bridgeRepo.put(makeBridge({ id: makeId(302), runId: makeId(11) }));
      const results = await bridgeRepo.listByRun(runId);
      expect(results).toHaveLength(1);
      expect(results[0].kind).toBe('command');
    });

    it('listByWorkspace filters by workspaceId', async () => {
      await bridgeRepo.put(makeBridge({ id: makeId(301) }));
      await bridgeRepo.put(makeBridge({ id: makeId(302), workspaceId: makeId(99) }));
      const results = await bridgeRepo.listByWorkspace(workspaceId);
      expect(results).toHaveLength(1);
    });

    it('listActiveByRun returns only queued/running refs for a run', async () => {
      await bridgeRepo.put(makeBridge({ id: makeId(301), status: 'queued' }));
      await bridgeRepo.put(makeBridge({ id: makeId(302), status: 'running' }));
      await bridgeRepo.put(makeBridge({ id: makeId(303), status: 'completed' }));
      await bridgeRepo.put(makeBridge({ id: makeId(304), status: 'failed' }));
      await bridgeRepo.put(makeBridge({ id: makeId(305), status: 'queued', runId: makeId(11) }));
      const active = await bridgeRepo.listActiveByRun(runId);
      expect(active).toHaveLength(2);
      const statuses = active.map(r => r.status).sort();
      expect(statuses).toEqual(['queued', 'running']);
    });

    it('getByBridgeRunId finds ref by bridge run ID', async () => {
      await bridgeRepo.put(makeBridge({ id: makeId(301), bridgeRunId: 'br-abc' }));
      await bridgeRepo.put(makeBridge({ id: makeId(302), bridgeRunId: 'br-xyz' }));
      const found = await bridgeRepo.getByBridgeRunId('br-abc');
      expect(found).toBeDefined();
      expect(found!.id).toBe(makeId(301));
    });

    it('getByBridgeRunId returns undefined when not found', async () => {
      const result = await bridgeRepo.getByBridgeRunId('nonexistent');
      expect(result).toBeUndefined();
    });
  });

  describe('WorkspaceRunCheckpointRepository', () => {
    const makeCheckpoint = (overrides: Partial<WorkspaceRunCheckpoint> = {}): WorkspaceRunCheckpoint => ({
      id: makeId(400),
      workspaceId,
      runId,
      skillId,
      createdAt: ts,
      currentPhase: 'build',
      currentRole: 'executor',
      currentStep: 'step-1',
      workspaceStateSnapshot: { files: [] },
      runStateSnapshot: { iteration: 1 },
      ...overrides,
    });

    it('create and query by run', async () => {
      await checkpointRepo.put(makeCheckpoint({ id: makeId(401) }));
      await checkpointRepo.put(makeCheckpoint({ id: makeId(402), runId: makeId(11) }));
      const results = await checkpointRepo.listByRun(runId);
      expect(results).toHaveLength(1);
      expect(results[0].currentPhase).toBe('build');
    });

    it('getLatestByRun returns most recent checkpoint', async () => {
      await checkpointRepo.put(makeCheckpoint({ id: makeId(401), createdAt: '2025-01-15T10:00:00.000Z' as IsoDateString }));
      await checkpointRepo.put(makeCheckpoint({ id: makeId(402), createdAt: '2025-01-15T12:00:00.000Z' as IsoDateString }));
      await checkpointRepo.put(makeCheckpoint({ id: makeId(403), createdAt: '2025-01-15T11:00:00.000Z' as IsoDateString }));
      const latest = await checkpointRepo.getLatestByRun(runId);
      expect(latest).toBeDefined();
      expect(latest!.id).toBe(makeId(402));
    });

    it('getLatestByRun returns undefined when no checkpoints', async () => {
      const result = await checkpointRepo.getLatestByRun(makeId(999));
      expect(result).toBeUndefined();
    });
  });

  describe('WorkspaceRunEventRepository', () => {
    const makeEvent = (overrides: Partial<WorkspaceRunEvent> = {}): WorkspaceRunEvent => ({
      id: makeId(500),
      workspaceId,
      runId,
      skillId,
      event: 'step_completed',
      timestamp: ts,
      data: { stepName: 'lint' },
      ...overrides,
    });

    it('create and query by run', async () => {
      await eventRepo.put(makeEvent({ id: makeId(501) }));
      await eventRepo.put(makeEvent({ id: makeId(502), runId: makeId(11) }));
      const results = await eventRepo.listByRun(runId);
      expect(results).toHaveLength(1);
      expect(results[0].event).toBe('step_completed');
    });

    it('get returns undefined for nonexistent', async () => {
      const result = await eventRepo.get(makeId(999));
      expect(result).toBeUndefined();
    });

    it('listRecentByWorkspace returns events sorted by timestamp desc with limit', async () => {
      await eventRepo.put(makeEvent({ id: makeId(501), timestamp: '2025-01-15T10:00:00.000Z' as IsoDateString }));
      await eventRepo.put(makeEvent({ id: makeId(502), timestamp: '2025-01-15T12:00:00.000Z' as IsoDateString }));
      await eventRepo.put(makeEvent({ id: makeId(503), timestamp: '2025-01-15T11:00:00.000Z' as IsoDateString }));
      await eventRepo.put(makeEvent({ id: makeId(504), timestamp: '2025-01-15T09:00:00.000Z' as IsoDateString, workspaceId: makeId(99) }));

      const recent = await eventRepo.listRecentByWorkspace(workspaceId, 2);
      expect(recent).toHaveLength(2);
      expect(recent[0].id).toBe(makeId(502));
      expect(recent[1].id).toBe(makeId(503));
    });

    it('listRecentByWorkspace defaults to 50', async () => {
      const all = await eventRepo.listRecentByWorkspace(workspaceId);
      expect(all).toHaveLength(0);
    });
  });
});
