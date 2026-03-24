import type { IsoDateString, UUIDv7, Timestamped } from './common';
import type { SkillManifest } from './skill-manifest';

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
  manifest: SkillManifest;
  moduleSource: string;
  compiledModule: string | null;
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
  moduleSource: string;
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
  status: 'completed' | 'failed' | 'timeout';
  result: unknown;
  error: string | null;
  totalDuration: number;
  llmCallCount: number;
  toolCallCount: number;
}
