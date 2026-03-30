import type { UUIDv7, Timestamped } from './common';
import type { SkillManifest } from './skill-manifest';
import type { SkillConfigSchema } from './skill-config-schema';
import type { SecretRequirementDefinition } from './secret-binding';

/** Lifecycle status for a skill version. */
export type SkillVersionStatus = 'draft' | 'validated' | 'ready' | 'failed' | 'deprecated';

/**
 * Immutable versioned snapshot of a SkillDefinition.
 * Contains the manifest, module source, config schema, and secret requirements
 * for a specific version of a skill.
 * Unique constraint: (workspaceId, skillDefinitionId, version).
 */
export interface SkillVersion extends Timestamped {
  readonly id: UUIDv7;
  workspaceId: string;
  skillDefinitionId: UUIDv7;
  version: string;
  status: SkillVersionStatus;
  manifest: SkillManifest;
  moduleSource: string;
  compiledModule: string | null;
  /** Pre-bundled ESM source for skill-provided UI components (null if skill has no views). */
  uiModuleSource: string | null;
  configSchema: SkillConfigSchema | null;
  secretRequirements: SecretRequirementDefinition[];
  capabilitySummary: string[];
  changelog: string | null;
  compatibilityHash: string;
  runtimeDependencies: string[];
  requiredTools: string[];
  docs: string | null;
  createdBy: 'user' | 'agent' | 'system';
  metadata: Record<string, unknown>;
}
