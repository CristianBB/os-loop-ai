/**
 * Persistence record types for IndexedDB / Dexie storage.
 * These mirror domain model types but live in the infrastructure layer,
 * providing a stable contract that decouples schema evolution from domain changes.
 */

import type { IsoDateString, UUIDv7 } from '@/types/common';
import type { SkillSourceType } from '@/types/skill';
import type { SkillManifest } from '@/types/skill-manifest';
import type { SkillConfigSchema } from '@/types/skill-config-schema';
import type { SecretRequirementDefinition, SecretBindingStatus } from '@/types/secret-binding';

// SkillDefinitionRecord — mirrors SkillDefinition
export interface SkillDefinitionRecord {
  readonly id: UUIDv7;
  workspaceId: string;
  slug: string;
  displayName: string;
  description: string;
  sourceType: SkillSourceType;
  lifecycleStatus: 'draft' | 'ready' | 'deprecated' | 'archived';
  latestVersionId: UUIDv7 | null;
  defaultInstanceId: UUIDv7 | null;
  tags: string[];
  archivedAt: IsoDateString | null;
  metadata: Record<string, unknown>;
  readonly createdAt: IsoDateString;
  readonly updatedAt: IsoDateString;
}

// SkillVersionRecord — mirrors SkillVersion
export interface SkillVersionRecord {
  readonly id: UUIDv7;
  workspaceId: string;
  skillDefinitionId: UUIDv7;
  version: string;
  status: 'draft' | 'validated' | 'ready' | 'failed' | 'deprecated';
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
  readonly createdAt: IsoDateString;
  readonly updatedAt: IsoDateString;
}

// SkillInstanceRecord — mirrors SkillInstance
export interface SkillInstanceRecord {
  readonly id: UUIDv7;
  workspaceId: string;
  skillDefinitionId: UUIDv7;
  selectedVersionId: UUIDv7;
  instanceKey: string;
  displayName: string;
  purpose: string | null;
  status: 'draft' | 'configuring' | 'ready' | 'needs_reconfiguration' | 'error' | 'disabled' | 'archived';
  isDefault: boolean;
  configValues: Record<string, unknown>;
  lastValidationAt: IsoDateString | null;
  lastUsedAt: IsoDateString | null;
  archivedAt: IsoDateString | null;
  metadata: Record<string, unknown>;
  readonly createdAt: IsoDateString;
  readonly updatedAt: IsoDateString;
}

// SecretBindingRecord — mirrors SecretBinding
export interface SecretBindingRecord {
  readonly id: UUIDv7;
  workspaceId: string;
  skillInstanceId: UUIDv7;
  requirementKey: string;
  vaultSecretRef: string;
  status: SecretBindingStatus;
  lastValidatedAt: IsoDateString | null;
  metadata: Record<string, unknown>;
  readonly createdAt: IsoDateString;
  readonly updatedAt: IsoDateString;
}

// SkillNormalizationAuditRecordRow — mirrors SkillNormalizationAuditRecord
// Named with "Row" suffix to avoid collision with the domain type of the same name.
export interface SkillNormalizationAuditRecordRow {
  id: UUIDv7;
  workspaceId: string;
  canonicalSkillDefinitionId: UUIDv7;
  duplicateSkillDefinitionIds: UUIDv7[];
  createdVersionIds: UUIDv7[];
  createdInstanceIds: UUIDv7[];
  archivedSkillDefinitionIds: UUIDv7[];
  notes: string | null;
  createdAt: IsoDateString;
}
