import { ts, makeId } from '../../db-test-helpers';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import type { SecretBinding } from '@/types/secret-binding';
import type { SkillNormalizationAuditRecord } from '@/types/skill-read-models';
import type { SkillManifest } from '@/types/skill-manifest';

export const fullManifest: SkillManifest = {
  schemaVersion: '2.0',
  capabilities: ['test'],
  requiredBindings: [],
  permissions: [],
  inputSchema: {},
  outputSchema: {},
  compatibilityRequirements: [],
  oauth: [],
  llmUsage: [],
  wasm: [],
  views: [],
  tools: [],
  lifecycleHooks: [],
  sandbox: {
    isolation: 'standard',
    maxExecutionMs: 30000,
    maxMemoryMB: 64,
    allowedGlobals: [],
    networkRules: [],
  },
  supportedPlatforms: [],
  bridgeRequirement: 'never',
  workspaceSupport: 'none',
  workspaceSchemaVersion: null,
  longRunningSupport: 'none',
  userInputSupport: false,
  artifactVersioningSupport: false,
  executionMode: 'declarative',
  agenticConfig: {
    enabled: false,
    requiresWorkspace: false,
    supportsBackgroundExecution: false,
    supportsRoleBasedExecution: false,
    maxStepsPerRun: null,
    defaultStepBudget: null,
  },
};

export function makeDef(
  overrides: Partial<SkillDefinition> & { id: ReturnType<typeof makeId>; slug: string },
): SkillDefinition {
  return {
    workspaceId: 'default',
    displayName: overrides.slug,
    description: 'Contract test skill',
    sourceType: 'local',
    lifecycleStatus: 'ready',
    latestVersionId: null,
    defaultInstanceId: null,
    tags: [],
    archivedAt: null,
    metadata: {},
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

export function makeVer(
  overrides: Partial<SkillVersion> & { id: ReturnType<typeof makeId> },
): SkillVersion {
  return {
    workspaceId: 'default',
    skillDefinitionId: makeId(100),
    version: '1.0.0',
    status: 'ready',
    manifest: fullManifest,
    moduleSource: 'export async function execute() { return {}; }',
    compiledModule: null,
    uiModuleSource: null,
    configSchema: null,
    secretRequirements: [],
    capabilitySummary: ['test'],
    changelog: null,
    compatibilityHash: 'empty',
    runtimeDependencies: [],
    requiredTools: [],
    docs: null,
    createdBy: 'user',
    metadata: {},
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

export function makeInst(
  overrides: Partial<SkillInstance> & { id: ReturnType<typeof makeId> },
): SkillInstance {
  return {
    workspaceId: 'default',
    skillDefinitionId: makeId(100),
    selectedVersionId: makeId(200),
    instanceKey: 'test-instance',
    displayName: 'Test Instance',
    purpose: null,
    status: 'ready',
    isDefault: true,
    configValues: {},
    lastValidationAt: null,
    lastUsedAt: null,
    archivedAt: null,
    metadata: {},
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

export function makeBinding(
  overrides: Partial<SecretBinding> & { id: ReturnType<typeof makeId> },
): SecretBinding {
  return {
    workspaceId: 'default',
    skillInstanceId: makeId(100),
    requirementKey: 'api-token',
    vaultSecretRef: 'secret-1',
    status: 'active',
    lastValidatedAt: null,
    metadata: {},
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

export function makeAudit(
  overrides: Partial<SkillNormalizationAuditRecord> & { id: ReturnType<typeof makeId> },
): SkillNormalizationAuditRecord {
  return {
    workspaceId: 'default',
    canonicalSkillDefinitionId: makeId(100),
    duplicateSkillDefinitionIds: [],
    createdVersionIds: [],
    createdInstanceIds: [],
    archivedSkillDefinitionIds: [],
    notes: null,
    createdAt: ts,
    ...overrides,
  };
}
