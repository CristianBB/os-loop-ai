import type { IsoDateString, UUIDv7 } from './common';

export type ConversationStatus = 'active' | 'archived';
export type TitleSource = 'manual' | 'generated' | 'fallback';
export type MessageRole = 'user' | 'assistant' | 'system' | 'tool';
export type MessageStatus = 'pending' | 'streaming' | 'completed' | 'failed' | 'interrupted';
export type CompactionResultStatus = 'completed' | 'failed';

export interface ConversationSession {
  readonly id: UUIDv7;
  readonly agentId: UUIDv7;
  title: string | null;
  titleSource: TitleSource | null;
  status: ConversationStatus;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
  lastMessageAt: IsoDateString | null;
}

// --- Content block discriminated union (7 variants) ---

export interface TextContentBlock {
  readonly type: 'text';
  text: string;
}

export interface ToolActivityReferenceBlock {
  readonly type: 'tool_activity_reference';
  toolId: string;
  executionId: string;
}

export interface SkillActivityReferenceBlock {
  readonly type: 'skill_activity_reference';
  skillId: string;
  executionId: string;
}

export interface MarketplaceActivityReferenceBlock {
  readonly type: 'marketplace_activity_reference';
  searchId: string;
}

export type SystemNoteSeverity = 'info' | 'warning' | 'error';

export interface SystemNoteBlock {
  readonly type: 'system_note';
  note: string;
  severity: SystemNoteSeverity;
}

export interface VoiceTranscriptReferenceBlock {
  readonly type: 'voice_transcript_reference';
  transcriptId: string;
}

export interface SkillSetupReferenceBlock {
  readonly type: 'skill_setup_reference';
  skillId: string;
  skillName: string;
  requiredBindings: Array<{
    name: string;
    scope: string;
    description: string;
    required: boolean;
  }>;
  oauthProviders?: Array<{
    providerId: string;
    displayName: string;
    grantType: 'authorization_code' | 'client_credentials';
    authorizationUrl: string;
    tokenUrl: string;
    scopes: string[];
    pkceRequired: boolean;
    clientIdBinding: string;
    clientSecretBinding?: string;
    redirectPath: string;
  }>;
}

export interface ApprovalReferenceBlock {
  readonly type: 'approval_reference';
  requestId: string;
  runId: string;
  action: string;
  reason: string;
  options: string[];
  gatedAction?: Record<string, unknown>;
}

export type ConversationMessageContentBlock =
  | TextContentBlock
  | ToolActivityReferenceBlock
  | SkillActivityReferenceBlock
  | MarketplaceActivityReferenceBlock
  | SystemNoteBlock
  | VoiceTranscriptReferenceBlock
  | SkillSetupReferenceBlock
  | ApprovalReferenceBlock;

export type ContentBlockType = ConversationMessageContentBlock['type'];

// --- Messages ---

export interface ToolCall {
  toolId: string;
  args: Record<string, unknown>;
}

export interface ToolResult {
  toolId: string;
  result: unknown;
  error: string | null;
}

export interface ConversationMessage {
  readonly id: UUIDv7;
  readonly sessionId: UUIDv7;
  role: MessageRole;
  contentBlocks: ConversationMessageContentBlock[];
  status: MessageStatus;
  toolCalls: ToolCall[] | null;
  toolResults: ToolResult[] | null;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
  linkedRunId: UUIDv7 | null;
}

// --- Compaction ---

export interface ConversationCheckpointSummary {
  readonly id: UUIDv7;
  readonly sessionId: UUIDv7;
  turnRangeStart: number;
  turnRangeEnd: number;
  summary: string;
  goals: string[];
  unresolvedItems: string[];
  learnedPreferences: string[];
  referencedTools: string[];
  referencedSkills: string[];
  extractedMemoryCandidates: string[];
  createdAt: IsoDateString;
}

export interface ConversationCompactionResult {
  readonly jobId: UUIDv7;
  readonly sessionId: UUIDv7;
  status: CompactionResultStatus;
  messagesProcessed: number;
  checkpointId: UUIDv7 | null;
  error: string | null;
  completedAt: IsoDateString;
}

export interface ConversationTitleSuggestion {
  readonly sessionId: UUIDv7;
  title: string;
  source: 'generated';
}
