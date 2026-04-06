import { describe, it, expect, beforeEach } from 'vitest';
import { createSkillStore, type SkillStoreDeps, type SkillStoreRuntimeDeps } from '@/stores/skill-store';
import type { StoreApi } from 'zustand/vanilla';
import type { SkillStoreState } from '@/stores/skill-store';
import type { UUIDv7, IsoDateString } from '@/types';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import {
  createTestSkillStoreDeps,
  createInMemoryDefinitionRepo,
  createInMemoryVersionRepo,
  createInMemoryInstanceRepo,
  makeSkillManifest,
  makeSkillPackage,
} from './skill-store-test-helpers';

const ts = new Date().toISOString() as IsoDateString;

const INSTANCE_ID = '01942e8f-0003-7000-8000-000000000001' as UUIDv7;
const DEFINITION_ID = '01942e8f-0001-7000-8000-000000000001' as UUIDv7;
const VERSION_ID = '01942e8f-0002-7000-8000-000000000001' as UUIDv7;

function makeDefinition(overrides: Partial<SkillDefinition> = {}): SkillDefinition {
  return {
    id: DEFINITION_ID,
    workspaceId: 'default',
    slug: 'my-skill',
    displayName: 'My Skill',
    description: 'A test skill',
    sourceType: 'local',
    lifecycleStatus: 'ready',
    latestVersionId: VERSION_ID,
    defaultInstanceId: INSTANCE_ID,
    tags: [],
    archivedAt: null,
    metadata: {},
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

function makeVersion(overrides: Partial<SkillVersion> = {}): SkillVersion {
  return {
    id: VERSION_ID,
    workspaceId: 'default',
    skillDefinitionId: DEFINITION_ID,
    version: '1.0.0',
    status: 'ready',
    manifest: makeSkillManifest(),
    moduleSource: 'export async function execute(args, host) { return { ok: true }; }',
    compiledModule: null,
    uiModuleSource: null,
    configSchema: null,
    secretRequirements: [],
    capabilitySummary: [],
    changelog: null,
    compatibilityHash: 'test',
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

function makeInstance(overrides: Partial<SkillInstance> = {}): SkillInstance {
  return {
    id: INSTANCE_ID,
    workspaceId: 'default',
    skillDefinitionId: DEFINITION_ID,
    selectedVersionId: VERSION_ID,
    instanceKey: 'my-skill-default',
    displayName: 'My Skill',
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

function makeNoopRuntimeDeps(): SkillStoreRuntimeDeps {
  return {
    lifecycleService: {
      startRun: async () => ({ id: '' as UUIDv7 } as any),
      transitionTo: async () => {},
      markCompleted: async () => {},
      markFailed: async () => {},
      updateProgress: async () => {},
    } as any,
    workspaceService: undefined,
    getBridgeClient: () => undefined,
  };
}

describe('executeSkillAction – UUID-only resolution', () => {
  let deps: SkillStoreDeps;
  let store: StoreApi<SkillStoreState>;

  beforeEach(() => {
    deps = createTestSkillStoreDeps();
    store = createSkillStore(deps);
    // Inject runtime deps so executeSkillAction doesn't throw "runtime deps not injected"
    store.getState()._injectRuntimeDeps(makeNoopRuntimeDeps());
  });

  it('throws "Skill not found" when skill does not exist anywhere', async () => {
    await expect(
      store.getState().executeSkillAction('nonexistent-uuid', {}),
    ).rejects.toThrow(/Skill not found.*UUID/);
  });

  it('falls back to DB by instance ID when registry is empty and registers skill on-demand', async () => {
    const definition = makeDefinition();
    const version = makeVersion();
    const instance = makeInstance();

    await deps.definitionRepo.put(definition);
    await deps.versionRepo.put(version);
    await deps.instanceRepo.put(instance);

    // Registry is empty — skill is only in DB.
    // executeSkillAction will fail at the LLM/execution layer, but should NOT
    // throw "Skill not found" — that error means the DB fallback didn't work.
    try {
      await store.getState().executeSkillAction(INSTANCE_ID, {});
    } catch (err: any) {
      expect(err.message).not.toContain('Skill not found');
    }

    // Verify skill was registered on-demand by instance ID
    const resolved = deps.skillRegistry.resolve(INSTANCE_ID);
    expect(resolved).toBeTruthy();
    expect(resolved!.definition.slug).toBe('my-skill');
    expect(resolved!.instance.status).toBe('ready');
  });

  it('does not resolve by slug — only instance UUID works', async () => {
    const definition = makeDefinition();
    const version = makeVersion();
    const instance = makeInstance();

    await deps.definitionRepo.put(definition);
    await deps.versionRepo.put(version);
    await deps.instanceRepo.put(instance);

    await expect(
      store.getState().executeSkillAction('my-skill', {}),
    ).rejects.toThrow(/Skill not found.*UUID/);
  });

  it('skips archived definitions', async () => {
    const definition = makeDefinition({ lifecycleStatus: 'archived' });
    const version = makeVersion();
    const instance = makeInstance();

    await deps.definitionRepo.put(definition);
    await deps.versionRepo.put(version);
    await deps.instanceRepo.put(instance);

    await expect(
      store.getState().executeSkillAction(INSTANCE_ID, {}),
    ).rejects.toThrow(/Skill not found/);
  });

  it('skips instances that are not ready', async () => {
    const definition = makeDefinition();
    const version = makeVersion();
    const instance = makeInstance({ status: 'draft' });

    await deps.definitionRepo.put(definition);
    await deps.versionRepo.put(version);
    await deps.instanceRepo.put(instance);

    await expect(
      store.getState().executeSkillAction(INSTANCE_ID, {}),
    ).rejects.toThrow(/Skill not found/);
  });

  it('does not duplicate-register if another call registered first', async () => {
    const definition = makeDefinition();
    const version = makeVersion();
    const instance = makeInstance();

    await deps.definitionRepo.put(definition);
    await deps.versionRepo.put(version);
    await deps.instanceRepo.put(instance);

    // Pre-register in the registry
    deps.skillRegistry.register(definition, version, instance);

    // Should resolve from registry without error
    try {
      await store.getState().executeSkillAction(INSTANCE_ID, {});
    } catch (err: any) {
      expect(err.message).not.toContain('Skill not found');
    }
  });
});
