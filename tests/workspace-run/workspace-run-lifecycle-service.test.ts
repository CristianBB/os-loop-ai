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
import { DexieSkillWorkspaceRepository } from '@/lib/db/repositories/skill-workspace.repository';
import {
  createWorkspaceRunLifecycleService,
  type WorkspaceRunLifecycleService,
} from '@/lib/workspace-run/workspace-run-lifecycle.service';
import type { IsoDateString, UUIDv7 } from '@/types';
import type { SkillWorkspace } from '@/types/skill-workspace';

const workspaceId = makeId(1);
const skillId = makeId(2);
let idCounter = 100;

function nextId(): UUIDv7 {
  return makeId(++idCounter);
}

describe('WorkspaceRunLifecycleService', () => {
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
    db.close();
    await db.delete();
  });

  describe('startRun', () => {
    it('creates a run in queued status and logs a run.started event', async () => {
      const run = await service.startRun(workspaceId, skillId);
      expect(run.status).toBe('queued');
      expect(run.workspaceId).toBe(workspaceId);
      expect(run.skillId).toBe(skillId);

      const fetched = await runRepo.get(run.id);
      expect(fetched).toBeDefined();
      expect(fetched!.status).toBe('queued');

      const events = await eventRepo.listByRun(run.id);
      expect(events).toHaveLength(1);
      expect(events[0].event).toBe('run.started');
    });

    it('sets initialPhase when provided', async () => {
      const run = await service.startRun(workspaceId, skillId, 'build');
      expect(run.currentPhase).toBe('build');
    });

    it('rejects if an active run already exists for the workspace', async () => {
      await service.startRun(workspaceId, skillId);
      await expect(service.startRun(workspaceId, skillId)).rejects.toThrow();
    });
  });

  describe('transitionTo', () => {
    it('transitions from queued to running', async () => {
      const run = await service.startRun(workspaceId, skillId);
      const updated = await service.transitionTo(run.id, 'running');
      expect(updated.status).toBe('running');

      const events = await eventRepo.listByRun(run.id);
      const statusEvent = events.find(e => e.event === 'run.status_changed');
      expect(statusEvent).toBeDefined();
      expect(statusEvent!.data).toMatchObject({ from: 'queued', to: 'running' });
    });

    it('rejects invalid transitions', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await expect(service.transitionTo(run.id, 'completed')).rejects.toThrow();
    });

    it('rejects transition on nonexistent run', async () => {
      await expect(service.transitionTo(makeId(999), 'running')).rejects.toThrow();
    });
  });

  describe('updateProgress', () => {
    it('updates run progress fields and logs event', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');
      await service.updateProgress(run.id, {
        phase: 'lint',
        step: 'step-2',
        percent: 50,
        message: 'Linting...',
      });

      const fetched = await runRepo.get(run.id);
      expect(fetched!.currentPhase).toBe('lint');
      expect(fetched!.currentStep).toBe('step-2');
      expect(fetched!.progress.percent).toBe(50);
      expect(fetched!.progress.message).toBe('Linting...');

      const events = await eventRepo.listByRun(run.id);
      const progressEvent = events.find(e => e.event === 'run.progress');
      expect(progressEvent).toBeDefined();
    });
  });

  describe('role change events', () => {
    it('emits run.role_changed event when role transitions', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');

      await service.updateProgress(run.id, { role: 'researcher' });

      const events = await eventRepo.listByRun(run.id);
      const roleEvent = events.find(e => e.event === 'run.role_changed');
      expect(roleEvent).toBeDefined();
      expect(roleEvent!.data).toEqual({ from: null, to: 'researcher' });
    });

    it('emits run.role_changed when role changes from one to another', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');

      await service.updateProgress(run.id, { role: 'researcher' });
      await service.updateProgress(run.id, { role: 'writer' });

      const events = await eventRepo.listByRun(run.id);
      const roleEvents = events.filter(e => e.event === 'run.role_changed');
      expect(roleEvents).toHaveLength(2);
      expect(roleEvents[0].data).toEqual({ from: null, to: 'researcher' });
      expect(roleEvents[1].data).toEqual({ from: 'researcher', to: 'writer' });
    });

    it('does not emit run.role_changed when role is unchanged', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');

      await service.updateProgress(run.id, { role: 'researcher' });
      await service.updateProgress(run.id, { role: 'researcher' });

      const events = await eventRepo.listByRun(run.id);
      const roleEvents = events.filter(e => e.event === 'run.role_changed');
      expect(roleEvents).toHaveLength(1);
    });

    it('does not emit run.role_changed when progress update has no role', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');

      await service.updateProgress(run.id, { step: 'step-1', percent: 50 });

      const events = await eventRepo.listByRun(run.id);
      const roleEvents = events.filter(e => e.event === 'run.role_changed');
      expect(roleEvents).toHaveLength(0);
    });
  });

  describe('createCheckpoint', () => {
    it('creates a checkpoint and logs event', async () => {
      const run = await service.startRun(workspaceId, skillId, 'build');
      await service.transitionTo(run.id, 'running');
      const checkpoint = await service.createCheckpoint(run.id);

      expect(checkpoint.runId).toBe(run.id);
      expect(checkpoint.currentPhase).toBe('build');

      const latest = await checkpointRepo.getLatestByRun(run.id);
      expect(latest).toBeDefined();
      expect(latest!.id).toBe(checkpoint.id);

      const events = await eventRepo.listByRun(run.id);
      expect(events.some(e => e.event === 'run.checkpoint_created')).toBe(true);
    });
  });

  describe('requestUserInput / answerUserInput', () => {
    it('creates pending input request and transitions run to waiting_user_input', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');

      const req = await service.requestUserInput(run.id, {
        title: 'Confirm',
        message: 'Please confirm',
        inputSchema: { type: 'object' },
      });

      expect(req.status).toBe('pending');
      expect(req.runId).toBe(run.id);

      const updatedRun = await runRepo.get(run.id);
      expect(updatedRun!.status).toBe('waiting_user_input');
      expect(updatedRun!.waitingFor.kind).toBe('user_input');
      expect(updatedRun!.waitingFor.refId).toBe(req.id);
    });

    it('answerUserInput marks request answered and transitions run to running', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');
      const req = await service.requestUserInput(run.id, {
        title: 'Confirm',
        message: 'msg',
        inputSchema: {},
      });

      await service.answerUserInput(req.id, { confirmed: true });

      const updatedReq = await inputRepo.get(req.id);
      expect(updatedReq!.status).toBe('answered');
      expect(updatedReq!.response).toEqual({ confirmed: true });

      const updatedRun = await runRepo.get(run.id);
      expect(updatedRun!.status).toBe('running');
      expect(updatedRun!.waitingFor.kind).toBe('none');
    });
  });

  describe('cancelUserInput', () => {
    it('marks request cancelled and clears waitingFor', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');
      const req = await service.requestUserInput(run.id, {
        title: 'T',
        message: 'M',
        inputSchema: {},
      });

      await service.cancelUserInput(req.id);

      const updatedReq = await inputRepo.get(req.id);
      expect(updatedReq!.status).toBe('cancelled');

      const updatedRun = await runRepo.get(run.id);
      expect(updatedRun!.waitingFor.kind).toBe('none');
    });
  });

  describe('expireUserInput', () => {
    it('marks request expired and clears waitingFor', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');
      const req = await service.requestUserInput(run.id, {
        title: 'T',
        message: 'M',
        inputSchema: {},
      });

      await service.expireUserInput(req.id);

      const updatedReq = await inputRepo.get(req.id);
      expect(updatedReq!.status).toBe('expired');
    });
  });

  describe('trackBridgeJob / updateBridgeJobStatus', () => {
    it('creates bridge job ref and transitions run to waiting_bridge_job', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');

      const ref = await service.trackBridgeJob(run.id, {
        bridgeRunId: 'br-1',
        kind: 'command',
        requestId: 'req-1',
        command: 'npm install',
      });

      expect(ref.bridgeRunId).toBe('br-1');
      expect(ref.status).toBe('queued');

      const updatedRun = await runRepo.get(run.id);
      expect(updatedRun!.status).toBe('waiting_bridge_job');
      expect(updatedRun!.waitingFor.kind).toBe('bridge_job');
      expect(updatedRun!.waitingFor.refId).toBe(ref.id);
    });

    it('updateBridgeJobStatus on terminal clears waitingFor and transitions run to running', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');
      const ref = await service.trackBridgeJob(run.id, {
        bridgeRunId: 'br-1',
        kind: 'command',
        requestId: 'req-1',
        command: 'npm install',
      });

      await service.updateBridgeJobStatus(ref.id, 'completed');

      const updatedRef = await bridgeJobRepo.get(ref.id);
      expect(updatedRef!.status).toBe('completed');

      const updatedRun = await runRepo.get(run.id);
      expect(updatedRun!.status).toBe('running');
      expect(updatedRun!.waitingFor.kind).toBe('none');
    });

    it('updateBridgeJobStatus does not transition run if other active refs exist', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');
      const ref1 = await service.trackBridgeJob(run.id, {
        bridgeRunId: 'br-1',
        kind: 'command',
        requestId: 'req-1',
        command: 'cmd1',
      });
      const ref2 = await service.trackBridgeJob(run.id, {
        bridgeRunId: 'br-2',
        kind: 'command',
        requestId: 'req-2',
        command: 'cmd2',
      });

      await service.updateBridgeJobStatus(ref1.id, 'completed');

      const updatedRun = await runRepo.get(run.id);
      expect(updatedRun!.status).toBe('waiting_bridge_job');
    });

    it('trackBridgeJob for second job does not re-transition run', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');

      const ref1 = await service.trackBridgeJob(run.id, {
        bridgeRunId: 'br-first',
        kind: 'command',
        requestId: 'req-f1',
        command: 'cmd1',
      });

      // Run transitions to waiting_bridge_job on first track
      let runState = await runRepo.get(run.id);
      expect(runState!.status).toBe('waiting_bridge_job');

      const ref2 = await service.trackBridgeJob(run.id, {
        bridgeRunId: 'br-second',
        kind: 'install',
        requestId: 'req-f2',
        command: 'cmd2',
      });

      // Run should still be waiting_bridge_job, not re-transitioned
      runState = await runRepo.get(run.id);
      expect(runState!.status).toBe('waiting_bridge_job');

      // Both refs should exist
      const refs = await bridgeJobRepo.listByRun(run.id);
      expect(refs).toHaveLength(2);
    });

    it('updateBridgeJobStatus with mixed terminal and active jobs keeps run waiting', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');

      const ref1 = await service.trackBridgeJob(run.id, {
        bridgeRunId: 'br-a',
        kind: 'command',
        requestId: 'req-a',
        command: 'cmd-a',
      });
      const ref2 = await service.trackBridgeJob(run.id, {
        bridgeRunId: 'br-b',
        kind: 'command',
        requestId: 'req-b',
        command: 'cmd-b',
      });
      const ref3 = await service.trackBridgeJob(run.id, {
        bridgeRunId: 'br-c',
        kind: 'install',
        requestId: 'req-c',
        command: 'cmd-c',
      });

      // Complete ref1 and ref2, leave ref3 active
      await service.updateBridgeJobStatus(ref1.id, 'completed');
      await service.updateBridgeJobStatus(ref2.id, 'failed');

      let runState = await runRepo.get(run.id);
      expect(runState!.status).toBe('waiting_bridge_job');

      // Now complete ref3 — run should transition to running
      await service.updateBridgeJobStatus(ref3.id, 'completed');

      runState = await runRepo.get(run.id);
      expect(runState!.status).toBe('running');
    });
  });

  describe('markRecoverable', () => {
    it('sets recovery fields and transitions to recovering', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');

      await service.markRecoverable(run.id, { dirty: true });

      const fetched = await runRepo.get(run.id);
      expect(fetched!.status).toBe('recovering');
      expect(fetched!.recovery.recoverable).toBe(true);
      expect(fetched!.recovery.dirty).toBe(true);
    });

    it('sets checkpointId when provided', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');
      const cp = await service.createCheckpoint(run.id);

      await service.markRecoverable(run.id, { dirty: false, checkpointId: cp.id });

      const fetched = await runRepo.get(run.id);
      expect(fetched!.recovery.checkpointId).toBe(cp.id);
    });
  });

  describe('markFailed / markCompleted / markCancelled', () => {
    it('markFailed transitions to failed', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');
      await service.markFailed(run.id, 'something broke');

      const fetched = await runRepo.get(run.id);
      expect(fetched!.status).toBe('failed');
      expect(fetched!.recovery.lastRecoveryError).toBe('something broke');
    });

    it('markCompleted transitions to completed', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');
      await service.markCompleted(run.id);

      const fetched = await runRepo.get(run.id);
      expect(fetched!.status).toBe('completed');
      expect(fetched!.completedAt).toBe(ts);
    });

    it('markCancelled transitions to cancelled', async () => {
      const run = await service.startRun(workspaceId, skillId);
      await service.transitionTo(run.id, 'running');
      await service.markCancelled(run.id);

      const fetched = await runRepo.get(run.id);
      expect(fetched!.status).toBe('cancelled');
    });
  });

  describe('checkpoint with workspace state', () => {
    let workspaceRepo: DexieSkillWorkspaceRepository;
    let serviceWithWs: WorkspaceRunLifecycleService;

    beforeEach(() => {
      workspaceRepo = new DexieSkillWorkspaceRepository(db.skillWorkspaces);
      serviceWithWs = createWorkspaceRunLifecycleService({
        runRepo,
        checkpointRepo,
        eventRepo,
        inputRepo,
        bridgeJobRepo,
        workspaceRepo,
        generateId: nextId,
        now: () => ts,
      });
    });

    it('createCheckpoint captures actual workspace state', async () => {
      const ws: SkillWorkspace = {
        id: workspaceId,
        skillId,
        name: 'test-ws',
        description: null,
        status: 'active',
        metadata: {},
        state: { projectName: 'alpha', tasks: [{ id: 't1', status: 'done' }] },
        currentPhase: 'build',
        currentRole: 'architect',
        lockVersion: 0,
        createdAt: ts,
        updatedAt: ts,
      };
      await workspaceRepo.put(ws);

      const run = await serviceWithWs.startRun(workspaceId, skillId);
      await serviceWithWs.transitionTo(run.id, 'running');
      const cp = await serviceWithWs.createCheckpoint(run.id);

      expect(cp.workspaceStateSnapshot).toEqual({
        state: { projectName: 'alpha', tasks: [{ id: 't1', status: 'done' }] },
        currentPhase: 'build',
        currentRole: 'architect',
      });
    });

    it('retryFromCheckpoint restores workspace state from snapshot', async () => {
      const ws: SkillWorkspace = {
        id: workspaceId,
        skillId,
        name: 'test-ws',
        description: null,
        status: 'active',
        metadata: {},
        state: { projectName: 'alpha', tasks: [] },
        currentPhase: 'plan',
        currentRole: null,
        lockVersion: 0,
        createdAt: ts,
        updatedAt: ts,
      };
      await workspaceRepo.put(ws);

      const run = await serviceWithWs.startRun(workspaceId, skillId, 'plan');
      await serviceWithWs.transitionTo(run.id, 'running');
      await serviceWithWs.createCheckpoint(run.id);

      // Simulate work modifying workspace state after checkpoint
      await serviceWithWs.updateProgress(run.id, { phase: 'build' });
      const wsAfterWork = await workspaceRepo.get(workspaceId);
      const modified = { ...wsAfterWork!, state: { projectName: 'alpha', tasks: [{ id: 't1' }] }, currentPhase: 'build' };
      await workspaceRepo.put(modified);

      // Fail and retry from checkpoint
      await serviceWithWs.markRecoverable(run.id, { dirty: true });
      await serviceWithWs.markFailed(run.id, 'test failure');
      const newRun = await serviceWithWs.retryFromCheckpoint(run.id);

      expect(newRun.status).toBe('queued');
      expect(newRun.currentPhase).toBe('plan');

      // Workspace state should be restored to checkpoint values
      const restoredWs = await workspaceRepo.get(workspaceId);
      expect(restoredWs!.state).toEqual({ projectName: 'alpha', tasks: [] });
      expect(restoredWs!.currentPhase).toBe('plan');
    });

    it('createCheckpoint without workspaceRepo still works (empty snapshot)', async () => {
      // Service without workspaceRepo
      const run = await service.startRun(makeId(99), skillId);
      await service.transitionTo(run.id, 'running');
      const cp = await service.createCheckpoint(run.id);

      expect(cp.workspaceStateSnapshot).toEqual({});
    });
  });
});
