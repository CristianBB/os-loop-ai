import type { IsoDateString, UUIDv7 } from './common';
import type { SkillSourceType } from './skill';
import type { SkillDefinitionLifecycleStatus } from './skill-definition';
import type { SkillVersionStatus } from './skill-version';
import type { SkillInstanceStatus } from './skill-instance';
import type { SecretRequirementDefinition } from './secret-binding';
import type { SkillWorkspaceSupport, BridgeRequirement } from './skill-manifest';

/**
 * Read model for the skill family list page.
 * One row per SkillDefinition — families with multiple versions or instances still appear once.
 */
export interface SkillFamilyListItem {
  skillDefinitionId: UUIDv7;
  slug: string;
  displayName: string;
  description: string;
  sourceType: SkillSourceType;
  lifecycleStatus: SkillDefinitionLifecycleStatus;
  latestVersion: string | null;
  instanceCount: number;
  readyInstanceCount: number;
  needsReconfigurationInstanceCount: number;
  defaultInstanceId: UUIDv7 | null;
  workspaceSupport: SkillWorkspaceSupport;
  hasViews: boolean;
  bridgeRequirement: BridgeRequirement;
  updatedAt: IsoDateString;
}

/**
 * Read model for the version history inside a skill family detail view.
 */
export interface SkillVersionListItem {
  skillVersionId: UUIDv7;
  version: string;
  status: SkillVersionStatus;
  changelog: string | null;
  createdAt: IsoDateString;
  createdBy: 'user' | 'agent' | 'system';
  compatibilityHash: string;
}

/**
 * Read model for an instance row inside a skill family detail view.
 */
export interface SkillInstanceListItem {
  skillInstanceId: UUIDv7;
  instanceKey: string;
  displayName: string;
  purpose: string | null;
  selectedVersion: string;
  status: SkillInstanceStatus;
  isDefault: boolean;
  missingSecretRequirementCount: number;
  missingConfigRequirementCount: number;
  updatedAt: IsoDateString;
  lastUsedAt: IsoDateString | null;
}

/**
 * Composite read model for the skill family detail page.
 */
export interface SkillFamilyDetailView {
  family: SkillFamilyListItem;
  versions: SkillVersionListItem[];
  instances: SkillInstanceListItem[];
  secretRequirementsByVersion: Record<string, SecretRequirementDefinition[]>;
  defaultInstanceId: UUIDv7 | null;
}

/**
 * Structured result of upgrading/switching an instance to a new version.
 * Used in both UI display and service responses.
 */
export interface SkillInstanceUpgradeResult {
  skillInstanceId: UUIDv7;
  previousVersionId: UUIDv7;
  targetVersionId: UUIDv7;
  preservedBindingKeys: string[];
  missingRequirementKeys: string[];
  invalidatedBindingKeys: string[];
  preservedConfigKeys: string[];
  missingConfigKeys: string[];
  resultingStatus: 'ready' | 'needs_reconfiguration';
  userActionRequired: boolean;
}

/**
 * Audit record produced by the normalization/deduplication process.
 */
export interface SkillNormalizationAuditRecord {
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
