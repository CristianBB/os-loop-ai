import type { IsoDateString, UUIDv7 } from './common';
import type { MemoryCategory } from './memory';
import type {
  ConversationCheckpointSummary,
  ConversationMessage,
} from './conversation';
import type { NormalizedMessage, ToolCallRequest, ToolCallResult } from './providers';

export type RunTrigger = 'user_message' | 'system' | 'scheduler' | 'approval_response' | 'recovery' | 'retry';
export type RunStatus =
  | 'queued'
  | 'running'
  | 'waiting_tool'
  | 'waiting_approval'
  | 'completed'
  | 'failed'
  | 'interrupted'
  | 'cancelled';

export interface RunMetadata {
  estimatedDuration?: number;
  requiresLongRunning?: boolean;
  wakeLockAcquired?: boolean;
}

export interface AgentRun {
  readonly id: UUIDv7;
  readonly sessionId: UUIDv7;
  trigger: RunTrigger;
  status: RunStatus;
  startedAt: IsoDateString;
  completedAt: IsoDateString | null;
  toolCallsExecuted: number;
  error: string | null;
  predecessorRunId: UUIDv7 | null;
  retriedFromRunId: UUIDv7 | null;
  metadata?: RunMetadata;
}

export interface AgentRunStep {
  readonly id: UUIDv7;
  readonly runId: UUIDv7;
  stepNumber: number;
  toolCallId: string;
  toolName: string;
  args: Record<string, unknown>;
  result: string;
  isError: boolean;
  startedAt: IsoDateString;
  completedAt: IsoDateString;
}

// --- Run Checkpoint ---

export type CheckpointPhase =
  | 'pre_llm_call'
  | 'post_tool_calls_received'
  | 'post_tool_result'
  | 'pre_completion';

export interface RunCheckpoint {
  readonly id: UUIDv7;
  readonly runId: UUIDv7;
  readonly sessionId: UUIDv7;
  phase: CheckpointPhase;
  iteration: number;
  lastUserMessageId: UUIDv7 | null;
  lastAssistantMessageId: UUIDv7 | null;
  pendingToolCalls: ToolCallRequest[];
  completedToolResults: ToolCallResult[];
  accumulatedRunMessages: NormalizedMessage[];
  completedToolCallIds: string[];
  systemPrompt: string;
  activeObjective: string;
  createdAt: IsoDateString;
}

// --- Recoverability Classification ---

export type RecoverabilityClassification =
  | { kind: 'resumable'; checkpointId: UUIDv7; checkpointPhase: CheckpointPhase; iteration: number }
  | { kind: 'retryable'; lastUserMessageText: string; lastUserMessageId: UUIDv7; downgradedFromCheckpoint?: { checkpointId: UUIDv7; unsafePhase: CheckpointPhase } }
  | { kind: 'blocked_on_approval'; approvalRequestId: UUIDv7 }
  | { kind: 'unrecoverable'; reason: string };

// --- Planner Context ---

export interface PlannerContextSlot<T> {
  data: T;
  tokenBudget: number;
  priority: 'mandatory' | 'high' | 'medium';
}

export interface PlannerContext {
  systemPreamble: string;
  policies: string;
  userModel: string;
  currentDocuments: string;
  checkpointSummaries: ConversationCheckpointSummary[];
  retrievedMemories: Array<{ content: string; category: MemoryCategory; score: number }>;
  recentRawTurns: ConversationMessage[];
  activeObjective: string;
}
