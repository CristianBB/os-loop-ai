import { describe, it, expect } from 'vitest';
import type { IsoDateString, UUIDv7 } from '@/types';
import type {
  WorkspaceRunStatus,
  WorkspaceRun,
  UserInputRequestStatus,
  UserInputRequest,
  BridgeJobStatus,
  BridgeJobRef,
  WorkspaceRunCheckpoint,
  WorkspaceRunEvent,
} from '@/types/workspace-run';

const id = '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7;
const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;

describe('WorkspaceRun types', () => {
  it('WorkspaceRunStatus covers all 10 values', () => {
    const statuses: WorkspaceRunStatus[] = [
      'queued',
      'running',
      'waiting_user_input',
      'waiting_approval',
      'waiting_bridge_job',
      'paused',
      'completed',
      'failed',
      'cancelled',
      'recovering',
    ];
    expect(statuses).toHaveLength(10);
    const unique = new Set(statuses);
    expect(unique.size).toBe(10);
  });

  it('WorkspaceRun object satisfies the interface', () => {
    const run: WorkspaceRun = {
      id,
      workspaceId: id,
      skillId: id,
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
    };
    expect(run.id).toBe(id);
    expect(run.status).toBe('queued');
    expect(run.progress.percent).toBeNull();
    expect(run.waitingFor.kind).toBe('none');
    expect(run.recovery.recoverable).toBe(false);
  });

  it('UserInputRequestStatus covers all 4 values', () => {
    const statuses: UserInputRequestStatus[] = [
      'pending',
      'answered',
      'cancelled',
      'expired',
    ];
    expect(statuses).toHaveLength(4);
    expect(new Set(statuses).size).toBe(4);
  });

  it('UserInputRequest object satisfies the interface', () => {
    const req: UserInputRequest = {
      id,
      workspaceId: id,
      runId: id,
      skillId: id,
      title: 'Confirm action',
      message: 'Please confirm',
      inputSchema: { type: 'object' },
      status: 'pending',
      answeredAt: null,
      response: null,
      createdAt: ts,
      updatedAt: ts,
    };
    expect(req.title).toBe('Confirm action');
    expect(req.status).toBe('pending');
    expect(req.response).toBeNull();
  });

  it('BridgeJobStatus covers all 7 values', () => {
    const statuses: BridgeJobStatus[] = [
      'queued',
      'running',
      'completed',
      'failed',
      'terminated',
      'recovering',
      'unknown',
    ];
    expect(statuses).toHaveLength(7);
    expect(new Set(statuses).size).toBe(7);
  });

  it('BridgeJobRef object satisfies the interface', () => {
    const ref: BridgeJobRef = {
      id,
      workspaceId: id,
      runId: id,
      skillId: id,
      bridgeRunId: 'bridge-run-1',
      kind: 'command',
      status: 'queued',
      requestId: 'req-1',
      summary: { command: 'npm install', toolId: null },
      createdAt: ts,
      updatedAt: ts,
    };
    expect(ref.kind).toBe('command');
    expect(ref.summary.command).toBe('npm install');
  });

  it('WorkspaceRunCheckpoint object satisfies the interface', () => {
    const checkpoint: WorkspaceRunCheckpoint = {
      id,
      workspaceId: id,
      runId: id,
      skillId: id,
      createdAt: ts,
      currentPhase: 'build',
      currentRole: 'executor',
      currentStep: 'step-1',
      workspaceStateSnapshot: { files: [] },
      runStateSnapshot: { iteration: 3 },
    };
    expect(checkpoint.currentPhase).toBe('build');
    expect(checkpoint.workspaceStateSnapshot).toEqual({ files: [] });
  });

  it('WorkspaceRunEvent object satisfies the interface', () => {
    const event: WorkspaceRunEvent = {
      id,
      workspaceId: id,
      runId: id,
      skillId: id,
      event: 'step_completed',
      timestamp: ts,
      data: { stepName: 'lint' },
    };
    expect(event.event).toBe('step_completed');
    expect(event.data).toEqual({ stepName: 'lint' });
  });
});
