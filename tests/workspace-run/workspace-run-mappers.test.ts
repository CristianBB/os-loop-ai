import { describe, it, expect } from 'vitest';
import type { IsoDateString, UUIDv7 } from '@/types';
import type {
  WorkspaceRun,
  UserInputRequest,
  BridgeJobRef,
  WorkspaceRunCheckpoint,
  WorkspaceRunEvent,
} from '@/types/workspace-run';
import {
  toWorkspaceRunRecord,
  fromWorkspaceRunRecord,
  toUserInputRequestRecord,
  fromUserInputRequestRecord,
  toBridgeJobRefRecord,
  fromBridgeJobRefRecord,
  toWorkspaceRunCheckpointRecord,
  fromWorkspaceRunCheckpointRecord,
  toWorkspaceRunEventRecord,
  fromWorkspaceRunEventRecord,
} from '@/lib/db/mappers/workspace-run.mapper';

const id = '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7;
const ts = '2025-01-15T10:30:00.000Z' as IsoDateString;

describe('workspace-run mappers', () => {
  describe('WorkspaceRun round-trip', () => {
    it('toRecord -> fromRecord produces identical domain object', () => {
      const run: WorkspaceRun = {
        id,
        workspaceId: id,
        skillId: id,
        status: 'running',
        startedAt: ts,
        completedAt: null,
        currentPhase: 'planning',
        currentRole: 'architect',
        currentStep: 'step-2',
        progress: { percent: 50, message: 'halfway' },
        waitingFor: { kind: 'none', refId: null, prompt: null },
        recovery: { checkpointId: null, recoverable: true, dirty: false, lastRecoveryError: null },
        createdAt: ts,
        updatedAt: ts,
      };
      const record = toWorkspaceRunRecord(run);
      const roundTripped = fromWorkspaceRunRecord(record);
      expect(roundTripped).toEqual(run);
    });
  });

  describe('UserInputRequest round-trip', () => {
    it('toRecord -> fromRecord produces identical domain object', () => {
      const req: UserInputRequest = {
        id,
        workspaceId: id,
        runId: id,
        skillId: id,
        title: 'Choose option',
        message: 'Pick one',
        inputSchema: { type: 'string', enum: ['a', 'b'] },
        status: 'pending',
        answeredAt: null,
        response: null,
        createdAt: ts,
        updatedAt: ts,
      };
      const record = toUserInputRequestRecord(req);
      const roundTripped = fromUserInputRequestRecord(record);
      expect(roundTripped).toEqual(req);
    });
  });

  describe('BridgeJobRef round-trip', () => {
    it('toRecord -> fromRecord produces identical domain object', () => {
      const ref: BridgeJobRef = {
        id,
        workspaceId: id,
        runId: id,
        skillId: id,
        bridgeRunId: 'br-123',
        kind: 'install',
        status: 'completed',
        requestId: 'req-456',
        summary: { command: 'brew install node', toolId: 'tool-1' },
        createdAt: ts,
        updatedAt: ts,
      };
      const record = toBridgeJobRefRecord(ref);
      const roundTripped = fromBridgeJobRefRecord(record);
      expect(roundTripped).toEqual(ref);
    });
  });

  describe('WorkspaceRunCheckpoint round-trip', () => {
    it('toRecord -> fromRecord produces identical domain object', () => {
      const checkpoint: WorkspaceRunCheckpoint = {
        id,
        workspaceId: id,
        runId: id,
        skillId: id,
        createdAt: ts,
        currentPhase: 'execute',
        currentRole: 'builder',
        currentStep: 'compile',
        workspaceStateSnapshot: { config: { debug: true } },
        runStateSnapshot: { retries: 2 },
      };
      const record = toWorkspaceRunCheckpointRecord(checkpoint);
      const roundTripped = fromWorkspaceRunCheckpointRecord(record);
      expect(roundTripped).toEqual(checkpoint);
    });
  });

  describe('WorkspaceRunEvent round-trip', () => {
    it('toRecord -> fromRecord produces identical domain object', () => {
      const event: WorkspaceRunEvent = {
        id,
        workspaceId: id,
        runId: id,
        skillId: id,
        event: 'phase_changed',
        timestamp: ts,
        data: { from: 'plan', to: 'execute' },
      };
      const record = toWorkspaceRunEventRecord(event);
      const roundTripped = fromWorkspaceRunEventRecord(record);
      expect(roundTripped).toEqual(event);
    });
  });
});
