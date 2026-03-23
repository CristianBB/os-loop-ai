import type { IsoDateString, UUIDv7 } from './common';
import type { AgentDocumentType } from './agent';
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
  decisionsExecuted: number;
  error: string | null;
}

export interface AgentRunStep {
  readonly id: UUIDv7;
  readonly runId: UUIDv7;
  stepNumber: number;
  decision: AgentDecision;
  result: ExecutionResult;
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
  toolSummaries: Array<{ id: string; name: string; description: string }>;
  skillSummaries: Array<{ id: string; name: string; description: string; capabilities: string[] }>;
  checkpointSummaries: ConversationCheckpointSummary[];
  retrievedMemories: Array<{ content: string; category: MemoryCategory; score: number }>;
  recentRawTurns: ConversationMessage[];
  activeObjective: string;
}

// --- AgentDecision discriminated union (12 variants) ---

export interface RespondDecision {
  readonly type: 'respond';
  content: string;
}

export interface ToolDecision {
  readonly type: 'tool';
  toolId: string;
  args: Record<string, unknown>;
}

export interface SkillDecision {
  readonly type: 'skill';
  skillId: string;
  args: Record<string, unknown>;
}

export interface SelfModifyDocumentDecision {
  readonly type: 'self_modify_document';
  documentType: AgentDocumentType;
  patch: Record<string, unknown>;
}

export interface MemoryWriteDecision {
  readonly type: 'memory_write';
  category: MemoryCategory;
  content: string;
  metadata: Record<string, unknown>;
}

export interface ConversationCompactionDecision {
  readonly type: 'conversation_compact';
}

export interface MarketplaceSearchDecision {
  readonly type: 'marketplace_search';
  query: string;
  filters: Record<string, unknown> | null;
}

export interface SkillInstallDecision {
  readonly type: 'skill_install';
  sourceRepositoryId: string;
  skillSlug: string;
}

export interface SkillGenerateLocalDecision {
  readonly type: 'skill_generate_local';
  description: string;
  constraints: string[];
}

export interface SkillUpdateLocalDecision {
  readonly type: 'skill_update_local';
  skillId: string;
  changes: Record<string, unknown>;
}

export interface RequestApprovalDecision {
  readonly type: 'request_approval';
  action: string;
  reason: string;
  options: string[];
}

export interface FinalizeRunDecision {
  readonly type: 'finalize_run';
}

export type AgentDecision =
  | RespondDecision
  | ToolDecision
  | SkillDecision
  | SelfModifyDocumentDecision
  | MemoryWriteDecision
  | ConversationCompactionDecision
  | MarketplaceSearchDecision
  | SkillInstallDecision
  | SkillGenerateLocalDecision
  | SkillUpdateLocalDecision
  | RequestApprovalDecision
  | FinalizeRunDecision;

export type AgentDecisionType = AgentDecision['type'];

// --- ExecutionResult discriminated union (12 variants, one per decision) ---

export interface RespondResult {
  readonly type: 'respond';
  messageId: UUIDv7;
}

export interface ToolExecutionResultEntry {
  readonly type: 'tool';
  toolId: string;
  result: unknown;
  error: string | null;
  duration: number;
}

export interface SkillExecutionResultEntry {
  readonly type: 'skill';
  skillId: string;
  result: unknown;
  error: string | null;
  duration: number;
}

export interface SelfModifyDocumentResult {
  readonly type: 'self_modify_document';
  documentType: AgentDocumentType;
  newVersion: number;
}

export interface MemoryWriteResult {
  readonly type: 'memory_write';
  memoryId: UUIDv7;
}

export interface ConversationCompactionResultEntry {
  readonly type: 'conversation_compact';
  checkpointId: UUIDv7;
  messagesCompacted: number;
}

export interface MarketplaceSearchResultEntry {
  readonly type: 'marketplace_search';
  resultCount: number;
  results: Array<{
    sourceRepositoryId: string;
    skillSlug: string;
    title: string;
    shortDescription: string;
    sourceRepositoryUrl: string;
  }>;
  sourcesSummary: Array<{
    sourceId: string;
    sourceLabel: string;
    status: string;
    resultCount: number;
    errorMessage?: string;
  }>;
}

export interface SkillInstallResult {
  readonly type: 'skill_install';
  skillId: UUIDv7;
  version: string;
  sourceRepositoryId: string;
  sourceRepositoryUrl: string;
}

export interface SkillGenerateLocalResult {
  readonly type: 'skill_generate_local';
  skillId: UUIDv7;
  skillName: string;
}

export interface SkillUpdateLocalResult {
  readonly type: 'skill_update_local';
  skillId: string;
  newVersion: string;
}

export interface RequestApprovalResult {
  readonly type: 'request_approval';
  decision: string;
  resolvedBy: 'user' | 'timeout' | 'policy';
}

export interface FinalizeRunResult {
  readonly type: 'finalize_run';
  summary: string;
  totalDecisions: number;
  totalDuration: number;
}

export type ExecutionResult =
  | RespondResult
  | ToolExecutionResultEntry
  | SkillExecutionResultEntry
  | SelfModifyDocumentResult
  | MemoryWriteResult
  | ConversationCompactionResultEntry
  | MarketplaceSearchResultEntry
  | SkillInstallResult
  | SkillGenerateLocalResult
  | SkillUpdateLocalResult
  | RequestApprovalResult
  | FinalizeRunResult;

export type ExecutionResultType = ExecutionResult['type'];
