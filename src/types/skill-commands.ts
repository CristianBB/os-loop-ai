import type { UUIDv7 } from './index';
import type { SkillSourceType, SkillManifest } from './index';
import type { SecretRequirementDefinition } from './secret-binding';
import type { SkillConfigSchema } from './skill-config-schema';

export interface VersionMigrationPlan {
  requirementKeyRemap?: Record<string, string>;
  configKeyRemap?: Record<string, string>;
  notes?: string | null;
}

export interface CreateSkillDefinitionCommand {
  readonly kind: 'CREATE_DEFINITION';
  workspaceId: string;
  slug: string;
  displayName: string;
  description: string;
  sourceType: SkillSourceType;
  initialVersion?: {
    version: string;
    manifest: SkillManifest;
    moduleSource: string;
    configSchema?: SkillConfigSchema | null;
    secretRequirements?: SecretRequirementDefinition[];
    changelog?: string | null;
    createdBy: 'user' | 'agent' | 'system';
  };
  initialInstance?: {
    instanceKey: string;
    displayName: string;
    purpose?: string | null;
    configValues?: Record<string, unknown>;
    isDefault?: boolean;
  };
}

export interface CreateSkillVersionCommand {
  readonly kind: 'CREATE_VERSION';
  workspaceId: string;
  skillDefinitionId?: UUIDv7;
  slug?: string;
  version: string;
  manifest: SkillManifest;
  moduleSource: string;
  configSchema?: SkillConfigSchema | null;
  secretRequirements?: SecretRequirementDefinition[];
  changelog?: string | null;
  migrationPlan?: VersionMigrationPlan | null;
  createdBy: 'user' | 'agent' | 'system';
}

export interface CreateSkillInstanceCommand {
  readonly kind: 'CREATE_INSTANCE';
  workspaceId: string;
  skillDefinitionId?: UUIDv7;
  slug?: string;
  selectedVersionId?: UUIDv7;
  instanceKey: string;
  displayName: string;
  purpose?: string | null;
  configValues?: Record<string, unknown>;
  isDefault?: boolean;
  copyBindingsFromInstanceId?: string | null;
}

export interface UpdateSkillInstanceConfigurationCommand {
  readonly kind: 'UPDATE_INSTANCE_CONFIGURATION';
  workspaceId: string;
  skillInstanceId: UUIDv7;
  configValuesPatch?: Record<string, unknown>;
  secretBindingsPatch?: Array<{
    requirementKey: string;
    vaultSecretRef: string | null;
  }>;
}

export interface SwitchSkillInstanceVersionCommand {
  readonly kind: 'SWITCH_INSTANCE_VERSION';
  workspaceId: string;
  skillInstanceId: UUIDv7;
  targetVersionId: UUIDv7;
  autoMigrateCompatibleBindings: boolean;
  explicitRequirementKeyRemap?: Record<string, string>;
}

export type SkillMutationCommand =
  | CreateSkillDefinitionCommand
  | CreateSkillVersionCommand
  | CreateSkillInstanceCommand
  | UpdateSkillInstanceConfigurationCommand
  | SwitchSkillInstanceVersionCommand;
