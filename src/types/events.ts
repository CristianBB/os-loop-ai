import type { IsoDateString, UUIDv7 } from './common';
import type { VoiceSessionState } from './voice';

// --- Event envelope ---

export type RuntimeEventType =
  | 'run.created'
  | 'run.status'
  | 'run.completed'
  | 'run.failed'
  | 'thinking.started'
  | 'thinking.updated'
  | 'thinking.completed'
  | 'tool.started'
  | 'tool.progress'
  | 'tool.completed'
  | 'tool.failed'
  | 'skill.started'
  | 'skill.progress'
  | 'skill.completed'
  | 'skill.failed'
  | 'marketplace.search.started'
  | 'marketplace.search.completed'
  | 'skill.install.started'
  | 'skill.install.completed'
  | 'skill.generate.started'
  | 'skill.generate.completed'
  | 'approval.requested'
  | 'approval.resolved'
  | 'assistant.message.started'
  | 'assistant.message.delta'
  | 'assistant.message.completed'
  | 'memory.persisted'
  | 'conversation.compacted'
  | 'voice.state.changed';

// --- Payload interfaces for each event type ---

export interface RunCreatedPayload {
  sessionId: string;
  trigger: 'user_message' | 'system' | 'scheduler' | 'approval_response';
}

export interface RunStatusPayload {
  status: string;
  message: string;
}

export interface RunCompletedPayload {
  summary: string;
  decisionsExecuted: number;
  duration: number;
}

export interface RunFailedPayload {
  error: string;
  recoverable: boolean;
  partialResults: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface ThinkingStartedPayload {}

export interface ThinkingUpdatedPayload {
  summary: string;
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface ThinkingCompletedPayload {}

export interface ToolStartedPayload {
  toolId: string;
  toolName: string;
  args: Record<string, unknown>;
}

export interface ToolProgressPayload {
  toolId: string;
  progress: number;
  message: string;
}

export interface ToolCompletedPayload {
  toolId: string;
  result: unknown;
  duration: number;
}

export interface ToolFailedPayload {
  toolId: string;
  error: string;
  duration: number;
}

export interface SkillStartedPayload {
  skillId: string;
  skillName: string;
}

export interface SkillProgressPayload {
  skillId: string;
  progress: number;
  message: string;
}

export interface SkillCompletedPayload {
  skillId: string;
  result: unknown;
  duration: number;
}

export interface SkillFailedPayload {
  skillId: string;
  error: string;
  duration: number;
}

export interface MarketplaceSearchStartedPayload {
  query: string;
}

export interface MarketplaceSearchCompletedPayload {
  resultCount: number;
  results: Array<{ id: string; name: string; description: string }>;
}

export interface SkillInstallStartedPayload {
  skillId: string;
  skillName: string;
}

export interface SkillInstallCompletedPayload {
  skillId: string;
  skillName: string;
  version: string;
}

export interface SkillGenerateStartedPayload {
  description: string;
}

export interface SkillGenerateCompletedPayload {
  skillId: string;
  skillName: string;
}

export interface ApprovalRequestedPayload {
  action: string;
  reason: string;
  options: string[];
}

export interface ApprovalResolvedPayload {
  decision: string;
  resolvedBy: 'user' | 'timeout' | 'policy';
}

export interface AssistantMessageStartedPayload {
  messageId: string;
}

export interface AssistantMessageDeltaPayload {
  messageId: string;
  content: string;
}

export interface AssistantMessageCompletedPayload {
  messageId: string;
  finalContent: string;
}

export interface MemoryPersistedPayload {
  memoryId: string;
  category: string;
  summary: string;
}

export interface ConversationCompactedPayload {
  checkpointId: string;
  messagesCompacted: number;
}

export interface VoiceStateChangedPayload {
  voiceSessionId: string;
  state: VoiceSessionState;
  metadata: Record<string, unknown> | null;
}

// --- Mapped type: event type string -> payload ---

export interface RuntimeEventPayloadMap {
  'run.created': RunCreatedPayload;
  'run.status': RunStatusPayload;
  'run.completed': RunCompletedPayload;
  'run.failed': RunFailedPayload;
  'thinking.started': ThinkingStartedPayload;
  'thinking.updated': ThinkingUpdatedPayload;
  'thinking.completed': ThinkingCompletedPayload;
  'tool.started': ToolStartedPayload;
  'tool.progress': ToolProgressPayload;
  'tool.completed': ToolCompletedPayload;
  'tool.failed': ToolFailedPayload;
  'skill.started': SkillStartedPayload;
  'skill.progress': SkillProgressPayload;
  'skill.completed': SkillCompletedPayload;
  'skill.failed': SkillFailedPayload;
  'marketplace.search.started': MarketplaceSearchStartedPayload;
  'marketplace.search.completed': MarketplaceSearchCompletedPayload;
  'skill.install.started': SkillInstallStartedPayload;
  'skill.install.completed': SkillInstallCompletedPayload;
  'skill.generate.started': SkillGenerateStartedPayload;
  'skill.generate.completed': SkillGenerateCompletedPayload;
  'approval.requested': ApprovalRequestedPayload;
  'approval.resolved': ApprovalResolvedPayload;
  'assistant.message.started': AssistantMessageStartedPayload;
  'assistant.message.delta': AssistantMessageDeltaPayload;
  'assistant.message.completed': AssistantMessageCompletedPayload;
  'memory.persisted': MemoryPersistedPayload;
  'conversation.compacted': ConversationCompactedPayload;
  'voice.state.changed': VoiceStateChangedPayload;
}

// --- Generic typed event envelope ---

export type RuntimeEventOf<T extends RuntimeEventType> = {
  readonly eventId: UUIDv7;
  readonly runId: UUIDv7;
  readonly timestamp: IsoDateString;
  readonly type: T;
  readonly payload: RuntimeEventPayloadMap[T];
};

// --- Full union of all runtime events ---

export type RuntimeEvent = {
  [K in RuntimeEventType]: RuntimeEventOf<K>;
}[RuntimeEventType];

// --- Named event types for direct use ---

export type RunCreatedEvent = RuntimeEventOf<'run.created'>;
export type RunStatusEvent = RuntimeEventOf<'run.status'>;
export type RunCompletedEvent = RuntimeEventOf<'run.completed'>;
export type RunFailedEvent = RuntimeEventOf<'run.failed'>;
export type ThinkingStartedEvent = RuntimeEventOf<'thinking.started'>;
export type ThinkingUpdatedEvent = RuntimeEventOf<'thinking.updated'>;
export type ThinkingCompletedEvent = RuntimeEventOf<'thinking.completed'>;
export type ToolStartedEvent = RuntimeEventOf<'tool.started'>;
export type ToolProgressEvent = RuntimeEventOf<'tool.progress'>;
export type ToolCompletedEvent = RuntimeEventOf<'tool.completed'>;
export type ToolFailedEvent = RuntimeEventOf<'tool.failed'>;
export type SkillStartedEvent = RuntimeEventOf<'skill.started'>;
export type SkillProgressEvent = RuntimeEventOf<'skill.progress'>;
export type SkillCompletedEvent = RuntimeEventOf<'skill.completed'>;
export type SkillFailedEvent = RuntimeEventOf<'skill.failed'>;
export type MarketplaceSearchStartedEvent = RuntimeEventOf<'marketplace.search.started'>;
export type MarketplaceSearchCompletedEvent = RuntimeEventOf<'marketplace.search.completed'>;
export type SkillInstallStartedEvent = RuntimeEventOf<'skill.install.started'>;
export type SkillInstallCompletedEvent = RuntimeEventOf<'skill.install.completed'>;
export type SkillGenerateStartedEvent = RuntimeEventOf<'skill.generate.started'>;
export type SkillGenerateCompletedEvent = RuntimeEventOf<'skill.generate.completed'>;
export type ApprovalRequestedEvent = RuntimeEventOf<'approval.requested'>;
export type ApprovalResolvedEvent = RuntimeEventOf<'approval.resolved'>;
export type AssistantMessageStartedEvent = RuntimeEventOf<'assistant.message.started'>;
export type AssistantMessageDeltaEvent = RuntimeEventOf<'assistant.message.delta'>;
export type AssistantMessageCompletedEvent = RuntimeEventOf<'assistant.message.completed'>;
export type MemoryPersistedEvent = RuntimeEventOf<'memory.persisted'>;
export type ConversationCompactedEvent = RuntimeEventOf<'conversation.compacted'>;
export type VoiceStateChangedEvent = RuntimeEventOf<'voice.state.changed'>;
