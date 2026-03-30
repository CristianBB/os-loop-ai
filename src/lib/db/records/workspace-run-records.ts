/**
 * Persistence record types for WorkspaceRun entities in IndexedDB / Dexie.
 * Mirror domain model types from @/types/workspace-run.
 */

import type { IsoDateString, UUIDv7 } from '@/types/common';

// WorkspaceRunRecord — mirrors WorkspaceRun
export interface WorkspaceRunRecord {
  readonly id: UUIDv7;
  workspaceId: UUIDv7;
  skillId: UUIDv7;
  status: 'queued' | 'running' | 'waiting_user_input' | 'waiting_approval' | 'waiting_bridge_job' | 'paused' | 'completed' | 'failed' | 'cancelled' | 'recovering';
  startedAt: IsoDateString;
  completedAt: IsoDateString | null;
  currentPhase: string | null;
  currentRole: string | null;
  currentStep: string | null;
  progress: {
    percent: number | null;
    message: string | null;
  };
  waitingFor: {
    kind: 'none' | 'user_input' | 'approval' | 'bridge_job';
    refId: UUIDv7 | null;
    prompt: string | null;
  };
  recovery: {
    checkpointId: UUIDv7 | null;
    recoverable: boolean;
    dirty: boolean;
    reviewRequired: boolean;
    lastRecoveryError: string | null;
  };
  readonly createdAt: IsoDateString;
  readonly updatedAt: IsoDateString;
}

// UserInputRequestRecord — mirrors UserInputRequest
export interface UserInputRequestRecord {
  readonly id: UUIDv7;
  workspaceId: UUIDv7;
  runId: UUIDv7;
  skillId: UUIDv7;
  title: string;
  message: string;
  inputSchema: Record<string, unknown>;
  status: 'pending' | 'answered' | 'cancelled' | 'expired';
  answeredAt: IsoDateString | null;
  response: Record<string, unknown> | null;
  readonly createdAt: IsoDateString;
  readonly updatedAt: IsoDateString;
}

// BridgeJobRefRecord — mirrors BridgeJobRef
export interface BridgeJobRefRecord {
  readonly id: UUIDv7;
  workspaceId: UUIDv7 | null;
  runId: UUIDv7 | null;
  skillId: UUIDv7 | null;
  bridgeRunId: string;
  kind: 'command' | 'install' | 'tool_run';
  status: 'queued' | 'running' | 'completed' | 'failed' | 'terminated' | 'recovering' | 'unknown';
  requestId: string;
  summary: {
    command: string;
    toolId: string | null;
  };
  readonly createdAt: IsoDateString;
  readonly updatedAt: IsoDateString;
}

// WorkspaceRunCheckpointRecord — mirrors WorkspaceRunCheckpoint
export interface WorkspaceRunCheckpointRecord {
  readonly id: UUIDv7;
  workspaceId: UUIDv7;
  runId: UUIDv7;
  skillId: UUIDv7;
  createdAt: IsoDateString;
  currentPhase: string | null;
  currentRole: string | null;
  currentStep: string | null;
  workspaceStateSnapshot: Record<string, unknown>;
  runStateSnapshot: Record<string, unknown>;
}

// WorkspaceRunEventRecord — mirrors WorkspaceRunEvent
export interface WorkspaceRunEventRecord {
  readonly id: UUIDv7;
  workspaceId: UUIDv7;
  runId: UUIDv7;
  skillId: UUIDv7;
  event: string;
  timestamp: IsoDateString;
  data: Record<string, unknown>;
}
