import type { IsoDateString, UUIDv7 } from './common';
import type { MemoryCategory } from './memory';
import type {
  ConversationCheckpointSummary,
  ConversationMessage,
} from './conversation';

export type RunTrigger = 'user_message' | 'system' | 'scheduler' | 'approval_response';
export type RunStatus = 'running' | 'paused' | 'completed' | 'failed';

export interface AgentRun {
  readonly id: UUIDv7;
  readonly sessionId: UUIDv7;
  trigger: RunTrigger;
  status: RunStatus;
  startedAt: IsoDateString;
  completedAt: IsoDateString | null;
  toolCallsExecuted: number;
  error: string | null;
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
