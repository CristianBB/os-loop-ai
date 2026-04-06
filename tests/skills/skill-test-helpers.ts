import type {
  UUIDv7,
  IsoDateString,
  SkillPackage,
  SkillManifest,
  SkillAuthorshipMeta,
  SkillSourceType,
  SkillLifecycleState,
} from '@/types';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import { normalizeManifest } from '@/lib/skills/manifest-normalizer';

let idCounter = 0;

export function makeSkillId(): UUIDv7 {
  return `01942e8f-9000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

export function resetSkillIdCounter(): void {
  idCounter = 0;
}

export const skillTs = '2025-06-01T12:00:00.000Z' as IsoDateString;
export const skillTs2 = '2025-06-02T12:00:00.000Z' as IsoDateString;

export const DEFAULT_MODULE_SOURCE = 'export async function execute(args, host) { return { result: "ok" }; }';

export function makeSkillManifest(overrides: Partial<SkillManifest> = {}): SkillManifest {
  return {
    schemaVersion: '2.0' as const,
    capabilities: ['test-capability'],
    requiredBindings: [],
    permissions: [],
    inputSchema: { type: 'object', properties: {}, required: [] },
    outputSchema: { type: 'object', properties: { result: { type: 'string' } }, required: ['result'] },
    compatibilityRequirements: [],
    oauth: [],
    llmUsage: [],
    wasm: [],
    views: [],
    tools: [],
    lifecycleHooks: [],
    sandbox: { isolation: 'standard' as const, maxExecutionMs: 30000, maxMemoryMB: 64, allowedGlobals: [], networkRules: [] },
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
    ...overrides,
  };
}

export function makeSkillDraft(overrides: Partial<SkillPackage> = {}): SkillPackage {
  return {
    id: makeSkillId(),
    name: 'test-skill',
    description: 'A test skill',
    version: '0.1.0',
    sourceType: 'local' as SkillSourceType,
    lifecycleState: 'draft' as SkillLifecycleState,
    sourceRepositoryUrl: null,
    author: 'test-user',
    authorship: { origin: 'user' } as SkillAuthorshipMeta,
    moduleSource: DEFAULT_MODULE_SOURCE,
    manifest: makeSkillManifest(),
    compiledModule: null,
    uiModuleSource: null,
    config: null,
    configSchema: null,
    runtimeDependencies: [],
    requiredTools: [],
    docs: null,
    trustMetadata: null,
    installedAt: null,
    forkedFrom: null,
    createdAt: skillTs,
    updatedAt: skillTs,
    ...overrides,
  };
}

export function makeSkillPackage(overrides: Partial<SkillPackage> = {}): SkillPackage {
  return {
    id: makeSkillId(),
    name: 'test-skill',
    description: 'A test skill',
    version: '1.0.0',
    sourceType: 'local' as SkillSourceType,
    lifecycleState: 'installed' as SkillLifecycleState,
    sourceRepositoryUrl: null,
    author: 'test-user',
    authorship: { origin: 'user' } as SkillAuthorshipMeta,
    manifest: makeSkillManifest(),
    moduleSource: DEFAULT_MODULE_SOURCE,
    compiledModule: null,
    uiModuleSource: null,
    config: null,
    configSchema: null,
    runtimeDependencies: [],
    requiredTools: [],
    docs: null,
    trustMetadata: null,
    installedAt: skillTs,
    forkedFrom: null,
    createdAt: skillTs,
    updatedAt: skillTs,
    ...overrides,
  };
}

/**
 * Converts a legacy SkillPackage into the new domain model triple.
 * Test-only helper — mirrors the removed production buildFromLegacyPackage.
 */
export function buildFromLegacyPackage(pkg: SkillPackage): { definition: SkillDefinition; version: SkillVersion; instance: SkillInstance } {
  const now = pkg.updatedAt;
  const definition: SkillDefinition = {
    id: pkg.id as any,
    workspaceId: 'default',
    slug: pkg.name,
    displayName: pkg.name,
    description: pkg.description,
    sourceType: pkg.sourceType,
    lifecycleStatus: pkg.lifecycleState === 'draft' ? 'draft' : 'ready',
    latestVersionId: pkg.id as any,
    defaultInstanceId: pkg.id as any,
    tags: [],
    archivedAt: null,
    metadata: {},
    createdAt: pkg.createdAt,
    updatedAt: now,
  };

  const version: SkillVersion = {
    id: pkg.id as any,
    workspaceId: 'default',
    skillDefinitionId: pkg.id as any,
    version: pkg.version,
    status: pkg.lifecycleState === 'draft' ? 'draft' : 'ready',
    manifest: normalizeManifest(pkg.manifest),
    moduleSource: pkg.moduleSource,
    compiledModule: pkg.compiledModule,
    uiModuleSource: pkg.uiModuleSource ?? null,
    configSchema: pkg.configSchema,
    secretRequirements: [],
    capabilitySummary: pkg.manifest.capabilities ?? [],
    changelog: null,
    compatibilityHash: 'empty',
    runtimeDependencies: pkg.runtimeDependencies,
    requiredTools: pkg.requiredTools,
    docs: pkg.docs,
    createdBy: pkg.authorship.origin === 'agent' ? 'agent' : 'user',
    metadata: {},
    createdAt: pkg.createdAt,
    updatedAt: now,
  };

  const instance: SkillInstance = {
    id: pkg.id as any,
    workspaceId: 'default',
    skillDefinitionId: pkg.id as any,
    selectedVersionId: pkg.id as any,
    instanceKey: pkg.name,
    displayName: pkg.name,
    purpose: null,
    status: pkg.lifecycleState === 'ready' || pkg.lifecycleState === 'installed' || pkg.lifecycleState === 'configured' ? 'ready' : 'draft',
    isDefault: true,
    configValues: pkg.config ?? {},
    lastValidationAt: null,
    lastUsedAt: null,
    archivedAt: null,
    metadata: {},
    createdAt: pkg.createdAt,
    updatedAt: now,
  };

  return { definition, version, instance };
}

export interface CreateDraftInput {
  name: string;
  description: string;
  moduleSource: string;
  manifest?: Partial<SkillManifest>;
  authorship: SkillAuthorshipMeta;
  author: string;
}

export function makeCreateDraftInput(overrides: Partial<CreateDraftInput> = {}): CreateDraftInput {
  return {
    name: 'new-skill',
    description: 'A new skill',
    moduleSource: DEFAULT_MODULE_SOURCE,
    manifest: makeSkillManifest(),
    authorship: { origin: 'user' },
    author: 'test-user',
    ...overrides,
  };
}
