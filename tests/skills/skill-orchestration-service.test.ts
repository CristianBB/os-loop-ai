import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import 'fake-indexeddb/auto';
import {
  listSkillFamiliesForAgent,
  listSkillInstancesForAgent,
  resolveRunnableSkillInstance,
  executeSkillMutation,
  type SkillOrchestrationDeps,
} from '@/lib/skills/skill-orchestration-service';
import {
  AmbiguousSkillInstanceResolutionError,
  MissingSkillDefinitionError,
  DuplicateSkillSlugError,
} from '@/lib/skills/skill-errors';
import type { IsoDateString, UUIDv7, SkillManifest } from '@/types';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import type { SecretBinding, SecretRequirementDefinition } from '@/types/secret-binding';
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

describe.each(['dexie', 'in-memory'] as const)('skill-orchestration-service [%s]', (backend) => {
  let testDeps: TestDeps;
  let deps: SkillOrchestrationDeps;
  let idGen: () => UUIDv7;
  let tsGen: () => IsoDateString;

  function makeDefinition(overrides: Partial<SkillDefinition> = {}): SkillDefinition {
    const id = idGen();
    return {
      id,
      workspaceId: 'default',
      slug: 'test-skill',
      displayName: 'Test Skill',
      description: 'A test skill',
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
    tsGen = testDeps.tsGen;
    deps = {
      definitionRepo: testDeps.definitionRepo,
      versionRepo: testDeps.versionRepo,
      instanceRepo: testDeps.instanceRepo,
      secretBindingRepo: testDeps.secretBindingRepo,
      idGen,
      tsGen,
      transactionRunner: testDeps.transactionRunner,
    };
  });

  afterEach(async () => {
    await testDeps.cleanup();
  });

  describe('listSkillFamiliesForAgent', () => {
    it('returns enriched rows with instance counts', async () => {
      const def = makeDefinition({ slug: 'email-sender' });
      const ver = makeVersion(def.id, { version: '2.0.0' });
      const inst1 = makeInstance(def.id, ver.id, { instanceKey: 'prod' });
      const inst2 = makeInstance(def.id, ver.id, { instanceKey: 'staging' });
      await deps.definitionRepo.put({ ...def, latestVersionId: ver.id });
      await deps.versionRepo.put(ver);
      await deps.instanceRepo.put(inst1);
      await deps.instanceRepo.put(inst2);

      const families = await listSkillFamiliesForAgent(deps, 'default');
      expect(families).toHaveLength(1);
      expect(families[0].slug).toBe('email-sender');
      expect(families[0].latestVersion).toBe('2.0.0');
      expect(families[0].instanceCount).toBe(2);
      expect(families[0].readinessSummary).toBe('ready');
    });

    it('returns no_versions when definition has no latestVersionId', async () => {
      const def = makeDefinition({ slug: 'empty-skill' });
      await deps.definitionRepo.put(def);

      const families = await listSkillFamiliesForAgent(deps, 'default');
      expect(families[0].readinessSummary).toBe('no_versions');
    });

    it('returns no_instances when definition has version but no instances', async () => {
      const def = makeDefinition({ slug: 'lonely-skill' });
      const ver = makeVersion(def.id);
      await deps.definitionRepo.put({ ...def, latestVersionId: ver.id });
      await deps.versionRepo.put(ver);

      const families = await listSkillFamiliesForAgent(deps, 'default');
      expect(families[0].readinessSummary).toBe('no_instances');
    });
  });

  describe('listSkillInstancesForAgent', () => {
    it('accepts slug and returns instances with version info', async () => {
      const def = makeDefinition({ slug: 'email-sender' });
      const ver = makeVersion(def.id, { version: '1.2.0' });
      const inst = makeInstance(def.id, ver.id, { instanceKey: 'prod', isDefault: true });
      await deps.definitionRepo.put(def);
      await deps.versionRepo.put(ver);
      await deps.instanceRepo.put(inst);

      const instances = await listSkillInstancesForAgent(deps, 'default', 'email-sender');
      expect(instances).toHaveLength(1);
      expect(instances[0].instanceKey).toBe('prod');
      expect(instances[0].selectedVersion).toBe('1.2.0');
      expect(instances[0].isDefault).toBe(true);
    });

    it('accepts definition id as well', async () => {
      const def = makeDefinition({ slug: 'by-id-skill' });
      const ver = makeVersion(def.id);
      const inst = makeInstance(def.id, ver.id);
      await deps.definitionRepo.put(def);
      await deps.versionRepo.put(ver);
      await deps.instanceRepo.put(inst);

      const instances = await listSkillInstancesForAgent(deps, 'default', def.id);
      expect(instances).toHaveLength(1);
    });

    it('counts missing required bindings', async () => {
      const def = makeDefinition({ slug: 'needs-secrets' });
      const reqs: SecretRequirementDefinition[] = [
        { key: 'api-key', label: 'API Key', description: '', required: true, secretKind: 'api_key', allowReuseAcrossInstances: true, metadata: {} },
        { key: 'webhook', label: 'Webhook', description: '', required: true, secretKind: 'token', allowReuseAcrossInstances: true, metadata: {} },
      ];
      const ver = makeVersion(def.id, { secretRequirements: reqs });
      const inst = makeInstance(def.id, ver.id, { instanceKey: 'no-bindings' });
      await deps.definitionRepo.put(def);
      await deps.versionRepo.put(ver);
      await deps.instanceRepo.put(inst);

      const instances = await listSkillInstancesForAgent(deps, 'default', 'needs-secrets');
      expect(instances[0].missingRequirementsCount).toBe(2);
    });
  });

  describe('resolveRunnableSkillInstance', () => {
    it('resolves by instanceId directly', async () => {
      const def = makeDefinition({ slug: 'resolver-skill' });
      const ver = makeVersion(def.id);
      const inst = makeInstance(def.id, ver.id, { instanceKey: 'direct' });
      await deps.definitionRepo.put(def);
      await deps.versionRepo.put(ver);
      await deps.instanceRepo.put(inst);

      const result = await resolveRunnableSkillInstance(deps, {
        workspaceId: 'default',
        instanceId: inst.id,
      });
      expect(result.instance.id).toBe(inst.id);
      expect(result.definition.id).toBe(def.id);
      expect(result.version.id).toBe(ver.id);
    });

    it('resolves by slug when single active instance exists', async () => {
      const def = makeDefinition({ slug: 'single-inst' });
      const ver = makeVersion(def.id);
      const inst = makeInstance(def.id, ver.id, { instanceKey: 'only-one' });
      await deps.definitionRepo.put(def);
      await deps.versionRepo.put(ver);
      await deps.instanceRepo.put(inst);

      const result = await resolveRunnableSkillInstance(deps, {
        workspaceId: 'default',
        slug: 'single-inst',
      });
      expect(result.instance.id).toBe(inst.id);
    });

    it('resolves by slug to default instance when multiple exist', async () => {
      const def = makeDefinition({ slug: 'multi-inst' });
      const ver = makeVersion(def.id);
      const inst1 = makeInstance(def.id, ver.id, { instanceKey: 'prod', isDefault: true });
      const inst2 = makeInstance(def.id, ver.id, { instanceKey: 'staging' });
      await deps.definitionRepo.put({ ...def, defaultInstanceId: inst1.id });
      await deps.versionRepo.put(ver);
      await deps.instanceRepo.put(inst1);
      await deps.instanceRepo.put(inst2);

      const result = await resolveRunnableSkillInstance(deps, {
        workspaceId: 'default',
        slug: 'multi-inst',
      });
      expect(result.instance.id).toBe(inst1.id);
    });

    it('throws AmbiguousSkillInstanceResolutionError when multiple instances and no default', async () => {
      const def = makeDefinition({ slug: 'ambiguous-skill' });
      const ver = makeVersion(def.id);
      const inst1 = makeInstance(def.id, ver.id, { instanceKey: 'prod' });
      const inst2 = makeInstance(def.id, ver.id, { instanceKey: 'staging' });
      await deps.definitionRepo.put(def);
      await deps.versionRepo.put(ver);
      await deps.instanceRepo.put(inst1);
      await deps.instanceRepo.put(inst2);

      try {
        await resolveRunnableSkillInstance(deps, {
          workspaceId: 'default',
          slug: 'ambiguous-skill',
        });
        expect.fail('should have thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(AmbiguousSkillInstanceResolutionError);
        const e = err as AmbiguousSkillInstanceResolutionError;
        expect(e.slug).toBe('ambiguous-skill');
        expect(e.candidateInstanceIds).toHaveLength(2);
        expect(e.candidateInstanceKeys).toContain('prod');
        expect(e.candidateInstanceKeys).toContain('staging');
      }
    });

    it('resolves by slug + instanceKey when multiple instances exist', async () => {
      const def = makeDefinition({ slug: 'keyed-skill' });
      const ver = makeVersion(def.id);
      const inst1 = makeInstance(def.id, ver.id, { instanceKey: 'prod' });
      const inst2 = makeInstance(def.id, ver.id, { instanceKey: 'staging' });
      await deps.definitionRepo.put(def);
      await deps.versionRepo.put(ver);
      await deps.instanceRepo.put(inst1);
      await deps.instanceRepo.put(inst2);

      const result = await resolveRunnableSkillInstance(deps, {
        workspaceId: 'default',
        slug: 'keyed-skill',
        instanceKey: 'staging',
      });
      expect(result.instance.id).toBe(inst2.id);
    });
  });

  describe('executeSkillMutation', () => {
    it('CREATE_DEFINITION creates definition + version + instance', async () => {
      const result = await executeSkillMutation(deps, {
        kind: 'CREATE_DEFINITION',
        workspaceId: 'default',
        slug: 'brand-new',
        displayName: 'Brand New',
        description: 'A brand new skill',
        sourceType: 'generated',
        initialVersion: {
          version: '1.0.0',
          manifest: fullManifest,
          moduleSource: 'export function execute() {}',
          createdBy: 'agent',
        },
        initialInstance: {
          instanceKey: 'brand-new',
          displayName: 'Brand New',
        },
      });

      expect(result.definitionId).toBeTruthy();
      expect(result.versionId).toBeTruthy();
      expect(result.instanceId).toBeTruthy();

      // Verify definition is in DB
      const def = await deps.definitionRepo.get(result.definitionId);
      expect(def?.slug).toBe('brand-new');
    });

    it('CREATE_DEFINITION fails when slug already exists', async () => {
      const existingDef = makeDefinition({ slug: 'taken' });
      await deps.definitionRepo.put(existingDef);

      await expect(
        executeSkillMutation(deps, {
          kind: 'CREATE_DEFINITION',
          workspaceId: 'default',
          slug: 'taken',
          displayName: 'Duplicate',
          description: 'Should fail',
          sourceType: 'generated',
        }),
      ).rejects.toThrow(DuplicateSkillSlugError);
    });

    it('CREATE_VERSION adds version to existing definition without creating new definition', async () => {
      const def = makeDefinition({ slug: 'evolving-skill' });
      const ver1 = makeVersion(def.id, { version: '1.0.0' });
      await deps.definitionRepo.put({ ...def, latestVersionId: ver1.id });
      await deps.versionRepo.put(ver1);

      const result = await executeSkillMutation(deps, {
        kind: 'CREATE_VERSION',
        workspaceId: 'default',
        slug: 'evolving-skill',
        version: '2.0.0',
        manifest: fullManifest,
        moduleSource: 'export function execute() { return 2; }',
        createdBy: 'agent',
      });

      expect(result.definitionId).toBe(def.id);
      expect(result.versionId).toBeTruthy();

      // Only one definition should exist
      const allDefs = await deps.definitionRepo.getAll();
      expect(allDefs).toHaveLength(1);

      // Two versions should exist
      const versions = await deps.versionRepo.getByDefinitionId(def.id);
      expect(versions).toHaveLength(2);
    });

    it('CREATE_INSTANCE creates instance for existing definition', async () => {
      const def = makeDefinition({ slug: 'multi-use' });
      const ver = makeVersion(def.id);
      await deps.definitionRepo.put({ ...def, latestVersionId: ver.id });
      await deps.versionRepo.put(ver);

      const result = await executeSkillMutation(deps, {
        kind: 'CREATE_INSTANCE',
        workspaceId: 'default',
        slug: 'multi-use',
        instanceKey: 'staging-copy',
        displayName: 'Staging Copy',
        purpose: 'For staging environment',
      });

      expect(result.definitionId).toBe(def.id);
      expect(result.instanceId).toBeTruthy();

      const inst = await deps.instanceRepo.get(result.instanceId!);
      expect(inst?.instanceKey).toBe('staging-copy');
      expect(inst?.purpose).toBe('For staging environment');
    });

    it('CREATE_INSTANCE with copyBindingsFromInstanceId copies compatible bindings', async () => {
      const def = makeDefinition({ slug: 'copy-bindings' });
      const reqs: SecretRequirementDefinition[] = [
        { key: 'api-key', label: 'API Key', description: '', required: true, secretKind: 'api_key', allowReuseAcrossInstances: true, metadata: {} },
        { key: 'webhook', label: 'Webhook', description: '', required: true, secretKind: 'token', allowReuseAcrossInstances: true, metadata: {} },
      ];
      const ver = makeVersion(def.id, { secretRequirements: reqs });
      const sourceInst = makeInstance(def.id, ver.id, { instanceKey: 'source' });
      await deps.definitionRepo.put({ ...def, latestVersionId: ver.id });
      await deps.versionRepo.put(ver);
      await deps.instanceRepo.put(sourceInst);

      // Add bindings to source
      const binding: SecretBinding = {
        id: idGen(),
        workspaceId: 'default',
        skillInstanceId: sourceInst.id,
        requirementKey: 'api-key',
        vaultSecretRef: 'vault:key-1',
        status: 'active',
        lastValidatedAt: null,
        metadata: {},
        createdAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
        updatedAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      };
      await deps.secretBindingRepo.put(binding);

      const result = await executeSkillMutation(deps, {
        kind: 'CREATE_INSTANCE',
        workspaceId: 'default',
        slug: 'copy-bindings',
        instanceKey: 'target',
        displayName: 'Target',
        copyBindingsFromInstanceId: sourceInst.id,
      });

      // Target should have the api-key binding but not webhook (wasn't bound on source)
      const targetBindings = await deps.secretBindingRepo.getByInstanceId(result.instanceId!);
      expect(targetBindings).toHaveLength(1);
      expect(targetBindings[0].requirementKey).toBe('api-key');
      expect(targetBindings[0].vaultSecretRef).toBe('vault:key-1');
    });

    it('UPDATE_INSTANCE_CONFIGURATION updates config and bindings', async () => {
      const def = makeDefinition({ slug: 'config-skill' });
      const ver = makeVersion(def.id);
      const inst = makeInstance(def.id, ver.id, { instanceKey: 'to-configure' });
      await deps.definitionRepo.put(def);
      await deps.versionRepo.put(ver);
      await deps.instanceRepo.put(inst);

      const result = await executeSkillMutation(deps, {
        kind: 'UPDATE_INSTANCE_CONFIGURATION',
        workspaceId: 'default',
        skillInstanceId: inst.id,
        configValuesPatch: { setting: 'value' },
      });

      expect(result.instanceId).toBe(inst.id);
      const updated = await deps.instanceRepo.get(inst.id);
      expect(updated?.configValues).toEqual({ setting: 'value' });
    });

    it('SWITCH_INSTANCE_VERSION switches and returns result', async () => {
      const def = makeDefinition({ slug: 'switch-skill' });
      const ver1 = makeVersion(def.id, { version: '1.0.0' });
      const ver2 = makeVersion(def.id, { version: '2.0.0' });
      const inst = makeInstance(def.id, ver1.id, { instanceKey: 'switchable' });
      await deps.definitionRepo.put(def);
      await deps.versionRepo.put(ver1);
      await deps.versionRepo.put(ver2);
      await deps.instanceRepo.put(inst);

      const result = await executeSkillMutation(deps, {
        kind: 'SWITCH_INSTANCE_VERSION',
        workspaceId: 'default',
        skillInstanceId: inst.id,
        targetVersionId: ver2.id,
        autoMigrateCompatibleBindings: true,
      });

      expect(result.versionId).toBe(ver2.id);
      const updated = await deps.instanceRepo.get(inst.id);
      expect(updated?.selectedVersionId).toBe(ver2.id);
    });
  });
});
