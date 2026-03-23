import type { IsoDateString, UUIDv7, Timestamped } from './common';

export type SkillSourceType = 'builtin' | 'marketplace' | 'local' | 'generated' | 'private';

export type SkillLifecycleState =
  | 'draft'
  | 'validating'
  | 'validation_failed'
  | 'ready'
  | 'installed'
  | 'configured'
  | 'disabled'
  | 'incompatible'
  | 'update_available';

export interface RequiredBinding {
  name: string;
  scope: string;
  description: string;
  required: boolean;
}

export interface SkillPermission {
  type: 'network' | 'storage' | 'vault' | 'conversation';
  scope: string;
  description: string;
}

export interface SkillManifest {
  capabilities: string[];
  requiredBindings: RequiredBinding[];
  permissions: SkillPermission[];
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
  compatibilityRequirements: string[];
}

export interface TrustMetadata {
  verified: boolean;
  lastAuditedAt: IsoDateString | null;
  securityStatus: 'unaudited' | 'audited' | 'flagged';
  repositoryStars: number | null;
  lastCommitAt: IsoDateString | null;
  isOfficial: boolean;
}

// --- SkillStep discriminated union (6 variants) ---

export interface ToolCallStep {
  readonly type: 'tool_call';
  toolId: string;
  args: Record<string, unknown>;
}

export interface LlmCallStep {
  readonly type: 'llm_call';
  prompt: string;
  model: string | null;
  temperature: number | null;
}

export interface ConditionStep {
  readonly type: 'condition';
  expression: string;
  ifTrue: SkillStep[];
  ifFalse: SkillStep[];
}

export interface LoopStep {
  readonly type: 'loop';
  collection: string;
  itemVar: string;
  body: SkillStep[];
  maxIterations: number | null;
}

export interface InvokeSkillStep {
  readonly type: 'invoke_skill';
  skillId: string;
  args: Record<string, unknown>;
}

export interface ReturnStep {
  readonly type: 'return';
  value: unknown;
}

export type SkillStep =
  | ToolCallStep
  | LlmCallStep
  | ConditionStep
  | LoopStep
  | InvokeSkillStep
  | ReturnStep;

export type SkillStepType = SkillStep['type'];

// --- Authorship metadata ---

export interface SkillAuthorshipMeta {
  origin: 'user' | 'agent';
  agentRunId?: UUIDv7;
}

// --- Fork origin tracking ---

export interface ForkOriginMetadata {
  sourceRepositoryId: string;
  sourceRepositoryUrl: string;
  skillSlug: string;
  originalVersion: string;
}

// --- Skill entities ---

export interface SkillPackage extends Timestamped {
  readonly id: UUIDv7;
  name: string;
  description: string;
  version: string;
  sourceType: SkillSourceType;
  lifecycleState: SkillLifecycleState;
  sourceRepositoryUrl: string | null;
  author: string;
  authorship: SkillAuthorshipMeta;
  manifest: SkillManifest;
  steps: SkillStep[];
  config: Record<string, unknown> | null;
  configSchema: Record<string, unknown> | null;
  runtimeDependencies: string[];
  requiredTools: string[];
  docs: string | null;
  trustMetadata: TrustMetadata | null;
  installedAt: IsoDateString | null;
}

export interface SkillDraft {
  readonly id: UUIDv7;
  name: string;
  description: string;
  version: string;
  sourceType: SkillSourceType;
  author: string;
  authorship: SkillAuthorshipMeta;
  steps: SkillStep[];
  manifest: Partial<SkillManifest>;
  configSchema: Record<string, unknown> | null;
  runtimeDependencies: string[];
  requiredTools: string[];
  docs: string | null;
  forkedFrom: ForkOriginMetadata | null;
  createdAt: IsoDateString;
  updatedAt: IsoDateString;
}

export interface SkillExecutionDefinition {
  readonly skillId: UUIDv7;
  readonly executionId: UUIDv7;
  readonly runId: UUIDv7;
  args: Record<string, unknown>;
  timeout: number;
}

export interface SkillValidationResult {
  readonly skillId: UUIDv7;
  valid: boolean;
  issues: SkillValidationIssue[];
  errors: string[];
  warnings: string[];
}

export type SkillValidationSection = 'metadata' | 'manifest' | 'steps' | 'config';
export type SkillValidationSeverity = 'error' | 'warning';

export interface SkillValidationIssue {
  path: string;
  section: SkillValidationSection;
  severity: SkillValidationSeverity;
  message: string;
}

// --- Export / Distribution ---

export interface SkillDistributionMeta {
  exportedAt: IsoDateString;
  exportedBy: string;
  checksum: string;
  formatVersion: string;
}

export interface SkillExportPackage {
  formatVersion: '1.0';
  name: string;
  description: string;
  version: string;
  author: string;
  manifest: SkillManifest;
  steps: SkillStep[];
  configSchema: Record<string, unknown> | null;
  runtimeDependencies: string[];
  requiredTools: string[];
  docs: string | null;
  distributionMeta: SkillDistributionMeta;
}

// --- Execution ---

export interface SkillExecutionContext {
  readonly executionId: UUIDv7;
  readonly runId: UUIDv7;
  readonly skillId: UUIDv7;
  timeout: number;
  variables: Record<string, unknown>;
}

export interface SkillStepResult {
  stepIndex: number;
  stepType: SkillStepType;
  result: unknown;
  error: string | null;
  duration: number;
}

export interface SkillExecutionResult {
  readonly executionId: UUIDv7;
  readonly skillId: UUIDv7;
  status: 'completed' | 'failed' | 'timeout';
  result: unknown;
  error: string | null;
  stepResults: SkillStepResult[];
  totalDuration: number;
}
