import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import 'fake-indexeddb/auto';
import { createSkillDefinition, type SkillDefinitionServiceDeps } from '@/lib/skills/skill-definition-service';
import { createSkillVersion, publishSkillVersion, type SkillVersionServiceDeps } from '@/lib/skills/skill-version-service';
import {
  createSkillInstance,
  updateSkillInstanceConfiguration,
  switchSkillInstanceVersion,
  validateSkillInstance,
  setDefaultInstance,
  type SkillInstanceServiceDeps,
} from '@/lib/skills/skill-instance-service';
import type { SkillManifest } from '@/types';
import type { ToolRegistry } from '@/lib/tools/tool-registry';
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

const mockToolRegistry = { resolve: () => undefined } as unknown as ToolRegistry;

describe.each(['dexie', 'in-memory'] as const)('skill-instance-service [%s]', (backend) => {
  let testDeps: TestDeps;
  let defDeps: SkillDefinitionServiceDeps;
  let verDeps: SkillVersionServiceDeps;
  let instDeps: SkillInstanceServiceDeps;

  beforeEach(() => {
    testDeps = createTestDeps(backend);
    defDeps = {
      definitionRepo: testDeps.definitionRepo,
      versionRepo: testDeps.versionRepo,
      instanceRepo: testDeps.instanceRepo,
      idGen: testDeps.idGen,
      tsGen: testDeps.tsGen,
      transactionRunner: testDeps.transactionRunner,
    };
    verDeps = {
      definitionRepo: testDeps.definitionRepo,
      versionRepo: testDeps.versionRepo,
      toolRegistry: mockToolRegistry,
      idGen: testDeps.idGen,
      tsGen: testDeps.tsGen,
    };
    instDeps = {
      definitionRepo: testDeps.definitionRepo,
      versionRepo: testDeps.versionRepo,
      instanceRepo: testDeps.instanceRepo,
      secretBindingRepo: testDeps.secretBindingRepo,
      idGen: testDeps.idGen,
      tsGen: testDeps.tsGen,
      transactionRunner: testDeps.transactionRunner,
    };
  });

  afterEach(async () => {
    await testDeps.cleanup();
  });

  async function setupDefinitionWithVersion() {
    const { definition } = await createSkillDefinition(defDeps, {
      slug: 'test-skill',
      displayName: 'Test',
      description: 'Test',
      sourceType: 'local',
    });
    const ver = await createSkillVersion(verDeps, {
      skillDefinitionId: definition.id,
      version: '1.0.0',
      manifest: fullManifest,
      moduleSource: 'export async function execute() { return {}; }',
      createdBy: 'user',
    });
    await publishSkillVersion(verDeps, ver.id);
    return { definition, version: ver };
  }

  describe('createSkillInstance', () => {
    it('creates two instances for the same definition', async () => {
      const { definition, version } = await setupDefinitionWithVersion();

      const inst1 = await createSkillInstance(instDeps, {
        skillDefinitionId: definition.id,
        selectedVersionId: version.id,
        instanceKey: 'personal',
        displayName: 'Personal Account',
        isDefault: true,
      });

      const inst2 = await createSkillInstance(instDeps, {
        skillDefinitionId: definition.id,
        selectedVersionId: version.id,
        instanceKey: 'work',
        displayName: 'Work Account',
        purpose: 'Work email account',
      });

      expect(inst1.skillDefinitionId).toBe(definition.id);
      expect(inst2.skillDefinitionId).toBe(definition.id);
      expect(inst1.instanceKey).toBe('personal');
      expect(inst2.instanceKey).toBe('work');
    });

    it('rejects duplicate instanceKey', async () => {
      const { definition, version } = await setupDefinitionWithVersion();

      await createSkillInstance(instDeps, {
        skillDefinitionId: definition.id,
        selectedVersionId: version.id,
        instanceKey: 'unique-key',
        displayName: 'First',
      });

      await expect(
        createSkillInstance(instDeps, {
          skillDefinitionId: definition.id,
          selectedVersionId: version.id,
          instanceKey: 'unique-key',
          displayName: 'Duplicate',
        }),
      ).rejects.toThrow('already exists');
    });
  });

  describe('secret bindings isolated per instance', () => {
    it('bindings belong to specific instances', async () => {
      const { definition, version } = await setupDefinitionWithVersion();

      const inst1 = await createSkillInstance(instDeps, {
        skillDefinitionId: definition.id,
        selectedVersionId: version.id,
        instanceKey: 'inst-1',
        displayName: 'Instance 1',
      });

      const inst2 = await createSkillInstance(instDeps, {
        skillDefinitionId: definition.id,
        selectedVersionId: version.id,
        instanceKey: 'inst-2',
        displayName: 'Instance 2',
      });

      await updateSkillInstanceConfiguration(instDeps, {
        instanceId: inst1.id,
        configValues: {},
        secretBindings: [{ requirementKey: 'api-token', vaultSecretRef: 'secret-A' }],
      });

      await updateSkillInstanceConfiguration(instDeps, {
        instanceId: inst2.id,
        configValues: {},
        secretBindings: [{ requirementKey: 'api-token', vaultSecretRef: 'secret-B' }],
      });

      const bindings1 = await instDeps.secretBindingRepo.getByInstanceId(inst1.id);
      const bindings2 = await instDeps.secretBindingRepo.getByInstanceId(inst2.id);

      expect(bindings1).toHaveLength(1);
      expect(bindings1[0].vaultSecretRef).toBe('secret-A');
      expect(bindings2).toHaveLength(1);
      expect(bindings2[0].vaultSecretRef).toBe('secret-B');
    });
  });

  describe('switchSkillInstanceVersion', () => {
    it('preserves compatible bindings', async () => {
      const { definition } = await setupDefinitionWithVersion();

      // Create v1 with a secret requirement
      const v1 = await createSkillVersion(verDeps, {
        skillDefinitionId: definition.id,
        version: '1.1.0',
        manifest: fullManifest,
        moduleSource: '',
        secretRequirements: [
          { key: 'api-token', label: 'API Token', description: null, required: true, secretKind: 'api_key', allowReuseAcrossInstances: false, metadata: {} },
        ],
        createdBy: 'user',
      });
      await publishSkillVersion(verDeps, v1.id);

      const inst = await createSkillInstance(instDeps, {
        skillDefinitionId: definition.id,
        selectedVersionId: v1.id,
        instanceKey: 'compat-test',
        displayName: 'Compat Test',
      });

      await updateSkillInstanceConfiguration(instDeps, {
        instanceId: inst.id,
        configValues: {},
        secretBindings: [{ requirementKey: 'api-token', vaultSecretRef: 'my-secret' }],
      });

      // Create v2 with the same requirement
      const v2 = await createSkillVersion(verDeps, {
        skillDefinitionId: definition.id,
        version: '2.0.0',
        manifest: fullManifest,
        moduleSource: '',
        secretRequirements: [
          { key: 'api-token', label: 'API Token', description: null, required: true, secretKind: 'api_key', allowReuseAcrossInstances: false, metadata: {} },
        ],
        createdBy: 'user',
      });
      await publishSkillVersion(verDeps, v2.id);

      const { instance: updated, compatibility } = await switchSkillInstanceVersion(instDeps, inst.id, v2.id);
      expect(compatibility.preservedBindings).toContain('api-token');
      expect(compatibility.requiredUserAction).toBe(false);
      expect(updated.status).toBe('ready');
    });

    it('marks instance needs_reconfiguration when new requirements appear', async () => {
      const { definition } = await setupDefinitionWithVersion();

      const v1 = await createSkillVersion(verDeps, {
        skillDefinitionId: definition.id,
        version: '1.1.0',
        manifest: fullManifest,
        moduleSource: '',
        secretRequirements: [],
        createdBy: 'user',
      });
      await publishSkillVersion(verDeps, v1.id);

      const inst = await createSkillInstance(instDeps, {
        skillDefinitionId: definition.id,
        selectedVersionId: v1.id,
        instanceKey: 'reconfig-test',
        displayName: 'Reconfig Test',
      });

      // v2 introduces a new required secret
      const v2 = await createSkillVersion(verDeps, {
        skillDefinitionId: definition.id,
        version: '2.0.0',
        manifest: fullManifest,
        moduleSource: '',
        secretRequirements: [
          { key: 'new-secret', label: 'New Secret', description: null, required: true, secretKind: 'generic', allowReuseAcrossInstances: false, metadata: {} },
        ],
        createdBy: 'user',
      });
      await publishSkillVersion(verDeps, v2.id);

      const { instance: updated, compatibility } = await switchSkillInstanceVersion(instDeps, inst.id, v2.id);
      expect(compatibility.missingRequirements).toContain('new-secret');
      expect(compatibility.requiredUserAction).toBe(true);
      expect(updated.status).toBe('needs_reconfiguration');
    });
  });

  describe('validateSkillInstance', () => {
    it('returns valid when all required bindings are present', async () => {
      const { definition } = await setupDefinitionWithVersion();

      const v = await createSkillVersion(verDeps, {
        skillDefinitionId: definition.id,
        version: '1.1.0',
        manifest: fullManifest,
        moduleSource: '',
        secretRequirements: [
          { key: 'api-token', label: 'Token', description: null, required: true, secretKind: 'api_key', allowReuseAcrossInstances: false, metadata: {} },
        ],
        createdBy: 'user',
      });
      await publishSkillVersion(verDeps, v.id);

      const inst = await createSkillInstance(instDeps, {
        skillDefinitionId: definition.id,
        selectedVersionId: v.id,
        instanceKey: 'valid-test',
        displayName: 'Valid',
      });

      await updateSkillInstanceConfiguration(instDeps, {
        instanceId: inst.id,
        configValues: {},
        secretBindings: [{ requirementKey: 'api-token', vaultSecretRef: 'secret-1' }],
      });

      const result = await validateSkillInstance(instDeps, inst.id);
      expect(result.valid).toBe(true);
      expect(result.missingRequirements).toHaveLength(0);
    });

    it('returns invalid when required bindings are missing', async () => {
      const { definition } = await setupDefinitionWithVersion();

      const v = await createSkillVersion(verDeps, {
        skillDefinitionId: definition.id,
        version: '1.1.0',
        manifest: fullManifest,
        moduleSource: '',
        secretRequirements: [
          { key: 'required-secret', label: 'Required', description: null, required: true, secretKind: 'generic', allowReuseAcrossInstances: false, metadata: {} },
        ],
        createdBy: 'user',
      });
      await publishSkillVersion(verDeps, v.id);

      const inst = await createSkillInstance(instDeps, {
        skillDefinitionId: definition.id,
        selectedVersionId: v.id,
        instanceKey: 'invalid-test',
        displayName: 'Invalid',
      });

      const result = await validateSkillInstance(instDeps, inst.id);
      expect(result.valid).toBe(false);
      expect(result.missingRequirements).toContain('required-secret');
    });
  });

  describe('setDefaultInstance', () => {
    it('ensures only one default instance per definition', async () => {
      const { definition, version } = await setupDefinitionWithVersion();

      const inst1 = await createSkillInstance(instDeps, {
        skillDefinitionId: definition.id,
        selectedVersionId: version.id,
        instanceKey: 'default-a',
        displayName: 'A',
        isDefault: true,
      });

      const inst2 = await createSkillInstance(instDeps, {
        skillDefinitionId: definition.id,
        selectedVersionId: version.id,
        instanceKey: 'default-b',
        displayName: 'B',
      });

      // Switch default to inst2
      await setDefaultInstance(instDeps, inst2.id);

      const updatedInst1 = await instDeps.instanceRepo.get(inst1.id);
      const updatedInst2 = await instDeps.instanceRepo.get(inst2.id);

      expect(updatedInst1!.isDefault).toBe(false);
      expect(updatedInst2!.isDefault).toBe(true);

      // Definition should point to inst2
      const updatedDef = await defDeps.definitionRepo.get(definition.id);
      expect(updatedDef!.defaultInstanceId).toBe(inst2.id);
    });
  });
});
