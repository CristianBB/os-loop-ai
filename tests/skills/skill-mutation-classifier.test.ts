import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import 'fake-indexeddb/auto';
import {
  decideSkillMutationOperation,
  type MutationClassifierDeps,
} from '@/lib/skills/skill-mutation-classifier';
import type { IsoDateString, UUIDv7, SkillManifest } from '@/types';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import { createTestDeps, type TestDeps } from './create-test-deps';

const fullManifest: SkillManifest = {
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
  sandbox: { isolation: 'standard', maxExecutionMs: 30000, maxMemoryMB: 64, allowedGlobals: [], networkRules: [] },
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

describe.each(['dexie', 'in-memory'] as const)('decideSkillMutationOperation [%s]', (backend) => {
  let testDeps: TestDeps;
  let deps: MutationClassifierDeps;
  let idGen: () => UUIDv7;

  function makeDefinition(overrides: Partial<SkillDefinition> = {}): SkillDefinition {
    const id = idGen();
    return {
      id,
      workspaceId: 'default',
      slug: 'email-sender',
      displayName: 'Email Sender',
      description: 'Sends emails',
      sourceType: 'generated',
      lifecycleStatus: 'ready',
      latestVersionId: null,
      defaultInstanceId: null,
      tags: [],
      archivedAt: null,
      metadata: {},
      createdAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      updatedAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      ...overrides,
    };
  }

  function makeVersion(definitionId: UUIDv7, overrides: Partial<SkillVersion> = {}): SkillVersion {
    const id = idGen();
    return {
      id,
      workspaceId: 'default',
      skillDefinitionId: definitionId,
      version: '1.0.0',
      status: 'ready',
      manifest: fullManifest,
      moduleSource: 'export function execute() {}',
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
      createdBy: 'agent',
      metadata: {},
      createdAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      updatedAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      ...overrides,
    };
  }

  function makeInstance(definitionId: UUIDv7, versionId: UUIDv7, overrides: Partial<SkillInstance> = {}): SkillInstance {
    const id = idGen();
    return {
      id,
      workspaceId: 'default',
      skillDefinitionId: definitionId,
      selectedVersionId: versionId,
      instanceKey: `inst-${id}`,
      displayName: 'Test Instance',
      purpose: null,
      status: 'ready',
      isDefault: false,
      configValues: {},
      lastValidationAt: null,
      lastUsedAt: null,
      archivedAt: null,
      metadata: {},
      createdAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      updatedAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      ...overrides,
    };
  }

  beforeEach(() => {
    testDeps = createTestDeps(backend);
    idGen = testDeps.idGen;
    deps = {
      definitionRepo: testDeps.definitionRepo,
      versionRepo: testDeps.versionRepo,
      instanceRepo: testDeps.instanceRepo,
    };
  });

  afterEach(async () => {
    await testDeps.cleanup();
  });

  it('returns CREATE_DEFINITION when slug does not exist', async () => {
    const result = await decideSkillMutationOperation(deps, {
      workspaceId: 'default',
      slug: 'brand-new-skill',
      intent: 'create_or_update',
    });
    expect(result.operation).toBe('CREATE_DEFINITION');
    if (result.operation === 'CREATE_DEFINITION') {
      expect(result.slug).toBe('brand-new-skill');
    }
  });

  it('returns CREATE_VERSION when slug exists and intent is create_or_update', async () => {
    const def = makeDefinition({ slug: 'email-sender' });
    const ver = makeVersion(def.id);
    await deps.definitionRepo.put({ ...def, latestVersionId: ver.id });
    await deps.versionRepo.put(ver);

    const result = await decideSkillMutationOperation(deps, {
      workspaceId: 'default',
      slug: 'email-sender',
      intent: 'create_or_update',
    });
    expect(result.operation).toBe('CREATE_VERSION');
    if (result.operation === 'CREATE_VERSION') {
      expect(result.definitionId).toBe(def.id);
    }
  });

  it('NEVER returns CREATE_DEFINITION when slug exists, regardless of intent', async () => {
    const def = makeDefinition({ slug: 'email-sender' });
    await deps.definitionRepo.put(def);

    for (const intent of ['create_or_update', 'evolve_skill', 'configure_instance', 'add_instance', 'switch_version'] as const) {
      const result = await decideSkillMutationOperation(deps, {
        workspaceId: 'default',
        slug: 'email-sender',
        intent,
      });
      expect(result.operation).not.toBe('CREATE_DEFINITION');
    }
  });

  it('returns CREATE_VERSION when slug exists and intent is evolve_skill', async () => {
    const def = makeDefinition({ slug: 'email-sender' });
    await deps.definitionRepo.put(def);

    const result = await decideSkillMutationOperation(deps, {
      workspaceId: 'default',
      slug: 'email-sender',
      intent: 'evolve_skill',
    });
    expect(result.operation).toBe('CREATE_VERSION');
  });

  it('returns CREATE_INSTANCE when slug exists and intent is add_instance', async () => {
    const def = makeDefinition({ slug: 'email-sender' });
    await deps.definitionRepo.put(def);

    const result = await decideSkillMutationOperation(deps, {
      workspaceId: 'default',
      slug: 'email-sender',
      intent: 'add_instance',
    });
    expect(result.operation).toBe('CREATE_INSTANCE');
    if (result.operation === 'CREATE_INSTANCE') {
      expect(result.definitionId).toBe(def.id);
    }
  });

  it('returns UPDATE_INSTANCE_CONFIGURATION when intent is configure_instance and instance resolves by key', async () => {
    const def = makeDefinition({ slug: 'email-sender' });
    const ver = makeVersion(def.id);
    const inst = makeInstance(def.id, ver.id, { instanceKey: 'prod-instance' });
    await deps.definitionRepo.put(def);
    await deps.versionRepo.put(ver);
    await deps.instanceRepo.put(inst);

    const result = await decideSkillMutationOperation(deps, {
      workspaceId: 'default',
      slug: 'email-sender',
      instanceKey: 'prod-instance',
      intent: 'configure_instance',
    });
    expect(result.operation).toBe('UPDATE_INSTANCE_CONFIGURATION');
    if (result.operation === 'UPDATE_INSTANCE_CONFIGURATION') {
      expect(result.instanceId).toBe(inst.id);
    }
  });

  it('returns UPDATE_INSTANCE_CONFIGURATION for default instance when no instanceKey given', async () => {
    const ver = makeVersion(idGen());
    const inst = makeInstance(idGen(), ver.id, { isDefault: true });
    const def = makeDefinition({
      slug: 'email-sender',
      defaultInstanceId: inst.id,
      latestVersionId: ver.id,
    });
    // Fix: instance must reference this definition
    inst.skillDefinitionId = def.id;
    ver.skillDefinitionId = def.id;
    await deps.definitionRepo.put(def);
    await deps.versionRepo.put(ver);
    await deps.instanceRepo.put(inst);

    const result = await decideSkillMutationOperation(deps, {
      workspaceId: 'default',
      slug: 'email-sender',
      intent: 'configure_instance',
    });
    expect(result.operation).toBe('UPDATE_INSTANCE_CONFIGURATION');
    if (result.operation === 'UPDATE_INSTANCE_CONFIGURATION') {
      expect(result.instanceId).toBe(inst.id);
    }
  });

  it('returns SWITCH_INSTANCE_VERSION when intent is switch_version and instanceKey resolves', async () => {
    const def = makeDefinition({ slug: 'email-sender' });
    const ver = makeVersion(def.id);
    const inst = makeInstance(def.id, ver.id, { instanceKey: 'prod-instance' });
    await deps.definitionRepo.put(def);
    await deps.versionRepo.put(ver);
    await deps.instanceRepo.put(inst);

    const result = await decideSkillMutationOperation(deps, {
      workspaceId: 'default',
      slug: 'email-sender',
      instanceKey: 'prod-instance',
      intent: 'switch_version',
    });
    expect(result.operation).toBe('SWITCH_INSTANCE_VERSION');
    if (result.operation === 'SWITCH_INSTANCE_VERSION') {
      expect(result.instanceId).toBe(inst.id);
      expect(result.currentVersionId).toBe(ver.id);
    }
  });

  it('falls back to single active instance when no instanceKey or default', async () => {
    const def = makeDefinition({ slug: 'email-sender' });
    const ver = makeVersion(def.id);
    const inst = makeInstance(def.id, ver.id);
    await deps.definitionRepo.put(def);
    await deps.versionRepo.put(ver);
    await deps.instanceRepo.put(inst);

    const result = await decideSkillMutationOperation(deps, {
      workspaceId: 'default',
      slug: 'email-sender',
      intent: 'configure_instance',
    });
    expect(result.operation).toBe('UPDATE_INSTANCE_CONFIGURATION');
    if (result.operation === 'UPDATE_INSTANCE_CONFIGURATION') {
      expect(result.instanceId).toBe(inst.id);
    }
  });

  it('falls back to CREATE_INSTANCE when configure_instance has no resolvable instance', async () => {
    const def = makeDefinition({ slug: 'email-sender' });
    await deps.definitionRepo.put(def);
    // No instances at all

    const result = await decideSkillMutationOperation(deps, {
      workspaceId: 'default',
      slug: 'email-sender',
      intent: 'configure_instance',
    });
    expect(result.operation).toBe('CREATE_INSTANCE');
  });
});
