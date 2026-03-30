import type { IsoDateString, UUIDv7, Timestamped } from './common';
import type { SkillManifest, SkillExecutionMode, SkillAgenticConfig } from './skill-manifest';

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

// --- Trust metadata ---

export interface TrustMetadata {
  verified: boolean;
  lastAuditedAt: IsoDateString | null;
  securityStatus: 'unaudited' | 'audited' | 'flagged';
  repositoryStars: number | null;
  lastCommitAt: IsoDateString | null;
  isOfficial: boolean;
}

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
  manifest: Partial<SkillManifest>;
  moduleSource: string;
  compiledModule: string | null;
  /** Pre-bundled ESM source for skill-provided UI components (null if skill has no views). */
  uiModuleSource: string | null;
  config: Record<string, unknown> | null;
  configSchema: Record<string, unknown> | null;
  runtimeDependencies: string[];
  requiredTools: string[];
  docs: string | null;
  trustMetadata: TrustMetadata | null;
  installedAt: IsoDateString | null;
  forkedFrom: ForkOriginMetadata | null;
}

export function assertFullManifest(
  manifest: Partial<SkillManifest>,
): asserts manifest is SkillManifest {
  if (!manifest.schemaVersion || !manifest.capabilities || !manifest.sandbox) {
    throw new Error('Incomplete manifest: missing required fields (schemaVersion, capabilities, or sandbox)');
  }
}

export interface SkillExecutionDefinition {
  readonly skillId: UUIDv7;
  readonly executionId: UUIDv7;
  readonly runId: UUIDv7;
  args: Record<string, unknown>;
  timeout: number;
  /** Execution mode from the skill manifest (defaults to 'declarative' when absent). */
  executionMode?: SkillExecutionMode;
  /** Agentic configuration from the skill manifest (present only for agentic skills). */
  agenticConfig?: SkillAgenticConfig;
}

export interface SkillValidationResult {
  readonly skillId: UUIDv7;
  valid: boolean;
  issues: SkillValidationIssue[];
  errors: string[];
  warnings: string[];
}

export type SkillValidationSection = 'metadata' | 'manifest' | 'module' | 'config';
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
  formatVersion: '2.0';
  name: string;
  description: string;
  version: string;
  author: string;
  manifest: SkillManifest;
  moduleSource: string;
  /** Pre-bundled ESM source for skill-provided UI components (null if skill has no views). */
  uiModuleSource: string | null;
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
}

export interface SkillExecutionResult {
  readonly executionId: UUIDv7;
  readonly skillId: UUIDv7;
  status: 'completed' | 'failed' | 'timeout' | 'paused' | 'waiting_input' | 'budget_exceeded';
  result: unknown;
  error: string | null;
  totalDuration: number;
  llmCallCount: number;
  toolCallCount: number;
}
