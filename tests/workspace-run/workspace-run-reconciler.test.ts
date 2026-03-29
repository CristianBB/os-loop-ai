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
import {
  createWorkspaceRunReconciler,
  type BridgeJobClient,
} from '@/lib/workspace-run/workspace-run-reconciler';
import type { IsoDateString, UUIDv7 } from '@/types';
import type { BridgeJobDetail, BridgeJobListResponse } from '@/lib/bridge/contracts/jobs';

const workspaceId = makeId(1);
const skillId = makeId(2);
let idCounter = 100;

function nextId(): UUIDv7 {
  return makeId(++idCounter);
}

const FIXED_NOW = '2026-03-28T12:00:00.000Z' as IsoDateString;

function makeFakeBridgeClient(jobs: Record<string, BridgeJobDetail | null>): BridgeJobClient {
  return {
    async getJob(jobId: string) {
      const job = jobs[jobId];
      if (job === null) return null;
      if (job === undefined) return null;
      return job;
    },
  };
}

function makeBridgeJobDetail(overrides: Partial<BridgeJobDetail> = {}): BridgeJobDetail {
  return {
    jobId: 'br-1',
    requestId: 'req-1',
    kind: 'command',
    status: 'completed',
    startedAt: '2026-03-28T10:00:00.000Z',
    updatedAt: '2026-03-28T10:01:00.000Z',
    finishedAt: '2026-03-28T10:01:00.000Z',
    summary: { command: 'npm install', toolId: null },
    exitCode: 0,
    stdout: '',
    stderr: '',
    failureReason: null,
    recoveryHint: null,
    partialOutput: false,
    ...overrides,
  };
}

describe('WorkspaceRunReconciler', () => {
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
      runRepo,
      checkpointRepo,
      eventRepo,
      inputRepo,
      bridgeJobRepo,
      generateId: nextId,
      now: () => FIXED_NOW,
    });
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('skips already terminal runs', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await lifecycle.markCompleted(run.id);

    const reconciler = createWorkspaceRunReconciler({
      runRepo,
      bridgeJobRepo,
      inputRepo,
      checkpointRepo,
      lifecycle,
      bridgeClient: null,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);
    expect(result.inspectedRuns).toBe(0);
  });

  it('run waiting_bridge_job with completed bridge job transitions to running', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    const ref = await lifecycle.trackBridgeJob(run.id, {
      bridgeRunId: 'br-1',
      kind: 'command',
      requestId: 'req-1',
      command: 'npm install',
    });

    const client = makeFakeBridgeClient({
      'br-1': makeBridgeJobDetail({ status: 'completed' }),
    });

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: client,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);

    expect(result.updatedBridgeJobs).toContain(ref.id);
    const updatedRun = await runRepo.get(run.id);
    expect(updatedRun!.status).toBe('running');
  });

  it('run waiting_bridge_job with 404 bridge job is marked recoverable+dirty', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await lifecycle.trackBridgeJob(run.id, {
      bridgeRunId: 'br-missing',
      kind: 'command',
      requestId: 'req-1',
      command: 'npm install',
    });

    const client = makeFakeBridgeClient({ 'br-missing': null });

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: client,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);

    expect(result.markedRecoverable.length).toBeGreaterThan(0);
    const updatedRun = await runRepo.get(run.id);
    expect(updatedRun!.status).toBe('recovering');
    expect(updatedRun!.recovery.dirty).toBe(true);
  });

  it('bridge unavailable (null client) marks active runs with bridge refs as recoverable', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await lifecycle.trackBridgeJob(run.id, {
      bridgeRunId: 'br-1',
      kind: 'command',
      requestId: 'req-1',
      command: 'npm install',
    });

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: null,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);

    expect(result.markedRecoverable).toContain(run.id);
    const updatedRun = await runRepo.get(run.id);
    expect(updatedRun!.status).toBe('recovering');
    expect(updatedRun!.recovery.dirty).toBe(true);
  });

  it('expired user input is expired and run marked recoverable', async () => {
    const oldNow = '2026-03-26T10:00:00.000Z' as IsoDateString;
    let currentTime = oldNow;
    const oldLifecycle = createWorkspaceRunLifecycleService({
      runRepo, checkpointRepo, eventRepo, inputRepo, bridgeJobRepo,
      generateId: nextId,
      now: () => currentTime,
    });

    const run = await oldLifecycle.startRun(workspaceId, skillId);
    await oldLifecycle.transitionTo(run.id, 'running');
    const req = await oldLifecycle.requestUserInput(run.id, {
      title: 'Confirm',
      message: 'Please confirm',
      inputSchema: {},
    });

    // Now advance time by 48 hours
    currentTime = FIXED_NOW;

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle: oldLifecycle,
      bridgeClient: null,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);

    expect(result.expiredInputs).toContain(req.id);
    const updatedReq = await inputRepo.get(req.id);
    expect(updatedReq!.status).toBe('expired');

    expect(result.markedRecoverable).toContain(run.id);
  });

  it('stale running run with no recent events is marked recoverable', async () => {
    const oldTime = '2026-03-28T10:00:00.000Z' as IsoDateString;
    const staleLifecycle = createWorkspaceRunLifecycleService({
      runRepo, checkpointRepo, eventRepo, inputRepo, bridgeJobRepo,
      generateId: nextId,
      now: () => oldTime,
    });

    const run = await staleLifecycle.startRun(workspaceId, skillId);
    await staleLifecycle.transitionTo(run.id, 'running');

    // Now is 2 hours later
    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: null,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);

    expect(result.markedRecoverable).toContain(run.id);
  });

  it('recoverable run without checkpoint is marked failed', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await lifecycle.markRecoverable(run.id, { dirty: true });

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: null,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);

    expect(result.markedFailed).toContain(run.id);
    const updatedRun = await runRepo.get(run.id);
    expect(updatedRun!.status).toBe('failed');
  });

  it('recoverable run with checkpoint remains recoverable', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    const cp = await lifecycle.createCheckpoint(run.id);
    await lifecycle.markRecoverable(run.id, { dirty: true, checkpointId: cp.id });

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: null,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);

    expect(result.markedFailed).not.toContain(run.id);
    const updatedRun = await runRepo.get(run.id);
    expect(updatedRun!.status).toBe('recovering');
    expect(updatedRun!.recovery.recoverable).toBe(true);
  });

  it('reconcile without workspaceId processes all active runs', async () => {
    const ws2 = makeId(50);
    const run1 = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run1.id, 'running');

    // Need a different lifecycle for ws2 since startRun checks active per workspace
    const run2Id = nextId();
    await runRepo.put({
      id: run2Id,
      workspaceId: ws2,
      skillId,
      status: 'running',
      startedAt: '2026-03-28T10:00:00.000Z' as IsoDateString,
      completedAt: null,
      currentPhase: null,
      currentRole: null,
      currentStep: null,
      progress: { percent: null, message: null },
      waitingFor: { kind: 'none', refId: null, prompt: null },
      recovery: { checkpointId: null, recoverable: false, dirty: false, reviewRequired: false, lastRecoveryError: null },
      createdAt: '2026-03-28T10:00:00.000Z' as IsoDateString,
      updatedAt: '2026-03-28T10:00:00.000Z' as IsoDateString,
    });

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: null,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile();

    expect(result.inspectedRuns).toBe(2);
  });

  it('handles queued bridge jobs without marking recovery', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await lifecycle.trackBridgeJob(run.id, {
      bridgeRunId: 'br-queued',
      kind: 'command',
      requestId: 'req-q',
      command: 'npm install',
    });

    const client: BridgeJobClient = {
      async getJob(jobId: string) {
        if (jobId === 'br-queued') {
          return makeBridgeJobDetail({ jobId: 'br-queued', status: 'queued', finishedAt: null });
        }
        return null;
      },
    };

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: client,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);

    // Queued bridge job is active — should NOT trigger recovery
    expect(result.markedRecoverable).toHaveLength(0);
    expect(result.updatedBridgeJobs).toHaveLength(0);

    const updatedRun = await runRepo.get(run.id);
    expect(updatedRun!.status).toBe('waiting_bridge_job');
  });

  it('handles running bridge jobs without marking recovery', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await lifecycle.trackBridgeJob(run.id, {
      bridgeRunId: 'br-active',
      kind: 'command',
      requestId: 'req-a',
      command: 'npm test',
    });

    const client: BridgeJobClient = {
      async getJob(jobId: string) {
        if (jobId === 'br-active') {
          return makeBridgeJobDetail({ jobId: 'br-active', status: 'running', finishedAt: null });
        }
        return null;
      },
    };

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: client,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);

    expect(result.markedRecoverable).toHaveLength(0);
  });

  it('bulk reconciliation uses listJobs when available', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    const ref = await lifecycle.trackBridgeJob(run.id, {
      bridgeRunId: 'br-bulk',
      kind: 'command',
      requestId: 'req-b',
      command: 'npm build',
    });

    let getJobCalled = false;
    const client: BridgeJobClient = {
      async getJob() {
        getJobCalled = true;
        return null;
      },
      async listJobs(): Promise<BridgeJobListResponse> {
        return {
          jobs: [
            makeBridgeJobDetail({ jobId: 'br-bulk', status: 'completed' }),
          ],
          activeJobs: 0,
          maxConcurrentJobs: 4,
        };
      },
    };

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: client,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);

    // listJobs was used, so getJob should NOT have been called
    expect(getJobCalled).toBe(false);
    expect(result.updatedBridgeJobs).toContain(ref.id);

    const updatedRun = await runRepo.get(run.id);
    expect(updatedRun!.status).toBe('running');
  });

  it('multiple bridge jobs per run — only transitions when all terminal', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');

    const ref1 = await lifecycle.trackBridgeJob(run.id, {
      bridgeRunId: 'br-multi-1',
      kind: 'command',
      requestId: 'req-m1',
      command: 'cmd1',
    });
    const ref2 = await lifecycle.trackBridgeJob(run.id, {
      bridgeRunId: 'br-multi-2',
      kind: 'command',
      requestId: 'req-m2',
      command: 'cmd2',
    });
    const ref3 = await lifecycle.trackBridgeJob(run.id, {
      bridgeRunId: 'br-multi-3',
      kind: 'install',
      requestId: 'req-m3',
      command: 'cmd3',
    });

    // First reconcile: only 2 of 3 are terminal
    const client1: BridgeJobClient = {
      async getJob(jobId: string) {
        if (jobId === 'br-multi-1') return makeBridgeJobDetail({ jobId, status: 'completed' });
        if (jobId === 'br-multi-2') return makeBridgeJobDetail({ jobId, status: 'completed' });
        if (jobId === 'br-multi-3') return makeBridgeJobDetail({ jobId, status: 'running', finishedAt: null });
        return null;
      },
    };

    const reconciler1 = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: client1,
      now: () => FIXED_NOW,
    });
    await reconciler1.reconcile(workspaceId);

    // Run should still be waiting — ref3 is still Running on bridge
    let updatedRun = await runRepo.get(run.id);
    expect(updatedRun!.status).toBe('waiting_bridge_job');

    // Second reconcile: all 3 are terminal
    const client2: BridgeJobClient = {
      async getJob(jobId: string) {
        if (jobId === 'br-multi-3') return makeBridgeJobDetail({ jobId, status: 'completed' });
        return null; // ref1 and ref2 already updated, no longer active
      },
    };

    const reconciler2 = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: client2,
      now: () => FIXED_NOW,
    });
    await reconciler2.reconcile(workspaceId);

    updatedRun = await runRepo.get(run.id);
    expect(updatedRun!.status).toBe('running');
  });

  it('reconciles multiple bridge jobs across different workspaces', async () => {
    const ws2 = makeId(51);
    const run1 = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run1.id, 'running');
    await lifecycle.trackBridgeJob(run1.id, {
      bridgeRunId: 'br-ws1',
      kind: 'command',
      requestId: 'req-ws1',
      command: 'cmd1',
    });

    // Create run in ws2
    const run2Id = nextId();
    await runRepo.put({
      id: run2Id,
      workspaceId: ws2,
      skillId,
      status: 'waiting_bridge_job',
      startedAt: '2026-03-28T10:00:00.000Z' as IsoDateString,
      completedAt: null,
      currentPhase: null,
      currentRole: null,
      currentStep: null,
      progress: { percent: null, message: null },
      waitingFor: { kind: 'bridge_job', refId: null, prompt: null },
      recovery: { checkpointId: null, recoverable: false, dirty: false, reviewRequired: false, lastRecoveryError: null },
      createdAt: '2026-03-28T10:00:00.000Z' as IsoDateString,
      updatedAt: '2026-03-28T10:00:00.000Z' as IsoDateString,
    });
    const ref2Id = nextId();
    await bridgeJobRepo.put({
      id: ref2Id,
      workspaceId: ws2,
      runId: run2Id,
      skillId,
      bridgeRunId: 'br-ws2',
      kind: 'command',
      status: 'queued',
      requestId: 'req-ws2',
      summary: { command: 'cmd2', toolId: null },
      createdAt: '2026-03-28T10:00:00.000Z' as IsoDateString,
      updatedAt: '2026-03-28T10:00:00.000Z' as IsoDateString,
    });

    const client: BridgeJobClient = {
      async getJob(jobId: string) {
        if (jobId === 'br-ws1') return makeBridgeJobDetail({ jobId, status: 'completed' });
        if (jobId === 'br-ws2') return makeBridgeJobDetail({ jobId, status: 'queued', finishedAt: null });
        return null;
      },
    };

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: client,
      now: () => FIXED_NOW,
    });
    // Reconcile all workspaces
    const result = await reconciler.reconcile();

    expect(result.inspectedRuns).toBe(2);
    // ws1 job completed — ref updated
    expect(result.updatedBridgeJobs.length).toBeGreaterThan(0);
    // ws2 job queued — should NOT trigger recovery
    expect(result.markedRecoverable).not.toContain(run2Id);
  });

  it('bridge job with recovering status is treated as non-terminal/non-active (no-op)', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await lifecycle.trackBridgeJob(run.id, {
      bridgeRunId: 'br-recovering',
      kind: 'command',
      requestId: 'req-rec',
      command: 'npm build',
    });

    const client = makeFakeBridgeClient({
      'br-recovering': makeBridgeJobDetail({
        jobId: 'br-recovering',
        status: 'recovering',
        finishedAt: null,
      }),
    });

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: client,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);

    // 'recovering' is neither terminal nor active — reconciler should not act on it
    expect(result.markedRecoverable).toHaveLength(0);
    expect(result.updatedBridgeJobs).toHaveLength(0);
    const updatedRun = await runRepo.get(run.id);
    expect(updatedRun!.status).toBe('waiting_bridge_job');
  });

  it('failed bridge job with bridge_restart hint marks run as dirty/recoverable', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await lifecycle.trackBridgeJob(run.id, {
      bridgeRunId: 'br-restart',
      kind: 'command',
      requestId: 'req-r',
      command: 'npm build',
    });

    const client = makeFakeBridgeClient({
      'br-restart': makeBridgeJobDetail({
        jobId: 'br-restart',
        status: 'failed',
        exitCode: 1,
        recoveryHint: 'bridge_restart',
        partialOutput: true,
      }),
    });

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: client,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);

    expect(result.markedRecoverable).toContain(run.id);
    const updatedRun = await runRepo.get(run.id);
    expect(updatedRun!.recovery.dirty).toBe(true);
  });

  it('failed bridge job with timeout hint marks run as dirty/recoverable', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await lifecycle.trackBridgeJob(run.id, {
      bridgeRunId: 'br-timeout',
      kind: 'command',
      requestId: 'req-t',
      command: 'npm build',
    });

    const client = makeFakeBridgeClient({
      'br-timeout': makeBridgeJobDetail({
        jobId: 'br-timeout',
        status: 'terminated',
        exitCode: null,
        recoveryHint: 'timeout',
        partialOutput: true,
      }),
    });

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: client,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);

    expect(result.markedRecoverable).toContain(run.id);
    const updatedRun = await runRepo.get(run.id);
    expect(updatedRun!.recovery.dirty).toBe(true);
  });

  it('failed bridge job with spawn_failure hint does NOT mark dirty', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await lifecycle.trackBridgeJob(run.id, {
      bridgeRunId: 'br-spawn-fail',
      kind: 'command',
      requestId: 'req-sf',
      command: 'missing-binary',
    });

    const client = makeFakeBridgeClient({
      'br-spawn-fail': makeBridgeJobDetail({
        jobId: 'br-spawn-fail',
        status: 'failed',
        exitCode: null,
        recoveryHint: 'spawn_failure',
        partialOutput: false,
      }),
    });

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: client,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);

    // spawn_failure means nothing ran — no dirty state
    expect(result.markedRecoverable).toHaveLength(0);
    const updatedRun = await runRepo.get(run.id);
    expect(updatedRun!.status).toBe('running');
    expect(updatedRun!.recovery.dirty).toBe(false);
  });

  it('failed bridge job with null hint defaults to dirty (conservative)', async () => {
    const run = await lifecycle.startRun(workspaceId, skillId);
    await lifecycle.transitionTo(run.id, 'running');
    await lifecycle.trackBridgeJob(run.id, {
      bridgeRunId: 'br-null-hint',
      kind: 'command',
      requestId: 'req-nh',
      command: 'npm build',
    });

    const client = makeFakeBridgeClient({
      'br-null-hint': makeBridgeJobDetail({
        jobId: 'br-null-hint',
        status: 'failed',
        exitCode: 1,
        recoveryHint: null,
        partialOutput: false,
      }),
    });

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: client,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);

    // null hint = conservative default → dirty
    expect(result.markedRecoverable).toContain(run.id);
    const updatedRun = await runRepo.get(run.id);
    expect(updatedRun!.recovery.dirty).toBe(true);
  });

  it('stale waiting_approval run is marked recoverable', async () => {
    const oldTime = '2026-03-26T10:00:00.000Z' as IsoDateString;
    const oldLifecycle = createWorkspaceRunLifecycleService({
      runRepo, checkpointRepo, eventRepo, inputRepo, bridgeJobRepo,
      generateId: nextId,
      now: () => oldTime,
    });

    const run = await oldLifecycle.startRun(workspaceId, skillId);
    await oldLifecycle.transitionTo(run.id, 'running');
    await oldLifecycle.transitionTo(run.id, 'waiting_approval', 'needs approval');

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: null,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);

    expect(result.markedRecoverable).toContain(run.id);
    const updatedRun = await runRepo.get(run.id);
    expect(updatedRun!.status).toBe('recovering');
  });

  it('recent waiting_approval run is not marked recoverable', async () => {
    const recentTime = '2026-03-28T11:50:00.000Z' as IsoDateString;
    const recentLifecycle = createWorkspaceRunLifecycleService({
      runRepo, checkpointRepo, eventRepo, inputRepo, bridgeJobRepo,
      generateId: nextId,
      now: () => recentTime,
    });

    const run = await recentLifecycle.startRun(workspaceId, skillId);
    await recentLifecycle.transitionTo(run.id, 'running');
    await recentLifecycle.transitionTo(run.id, 'waiting_approval', 'needs approval');

    const reconciler = createWorkspaceRunReconciler({
      runRepo, bridgeJobRepo, inputRepo, checkpointRepo, lifecycle,
      bridgeClient: null,
      now: () => FIXED_NOW,
    });
    const result = await reconciler.reconcile(workspaceId);

    expect(result.markedRecoverable).toHaveLength(0);
    const updatedRun = await runRepo.get(run.id);
    expect(updatedRun!.status).toBe('waiting_approval');
  });
});
