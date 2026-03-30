import type { IsoDateString, UUIDv7, Timestamped } from './common';
import type { SkillExecutionMode } from './skill-manifest';

export type WorkspaceRunStatus =
  | 'queued'
  | 'running'
  | 'waiting_user_input'
  | 'waiting_approval'
  | 'waiting_bridge_job'
  | 'paused'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'recovering';

export interface WorkspaceRun extends Timestamped {
  readonly id: UUIDv7;
  workspaceId: UUIDv7;
  skillId: UUIDv7;
  status: WorkspaceRunStatus;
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
    /** True when dirty partial state requires explicit user review before a new run can start. */
    reviewRequired: boolean;
    lastRecoveryError: string | null;
  };
  /** Execution mode for this run (set at run creation, mirrors manifest). */
  executionMode?: SkillExecutionMode;
  /** Agentic step counter — incremented each time the skill reports a step. */
  stepCount?: number;
  /** Step budget from agenticConfig.defaultStepBudget (null = unlimited). */
  stepBudget?: number | null;
  /** Whether this run is eligible for background execution (from agenticConfig). */
  supportsBackgroundExecution?: boolean;
}

export type UserInputRequestStatus =
  | 'pending'
  | 'answered'
  | 'cancelled'
  | 'expired';

export interface UserInputRequest extends Timestamped {
  readonly id: UUIDv7;
  workspaceId: UUIDv7;
  runId: UUIDv7;
  skillId: UUIDv7;
  title: string;
  message: string;
  inputSchema: Record<string, unknown>;
  status: UserInputRequestStatus;
  answeredAt: IsoDateString | null;
  response: Record<string, unknown> | null;
}

export type BridgeJobStatus =
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'terminated'
  | 'recovering'
  | 'unknown';

export interface BridgeJobRef extends Timestamped {
  readonly id: UUIDv7;
  workspaceId: UUIDv7 | null;
  runId: UUIDv7 | null;
  skillId: UUIDv7 | null;
  bridgeRunId: string;
  kind: 'command' | 'install' | 'tool_run';
  status: BridgeJobStatus;
  requestId: string;
  summary: {
    command: string;
    toolId: string | null;
  };
}

export interface WorkspaceRunCheckpoint {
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

export interface WorkspaceRunEvent {
  readonly id: UUIDv7;
  workspaceId: UUIDv7;
  runId: UUIDv7;
  skillId: UUIDv7;
  event: string;
  timestamp: IsoDateString;
  data: Record<string, unknown>;
}
