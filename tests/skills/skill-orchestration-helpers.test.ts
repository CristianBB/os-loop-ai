import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import 'fake-indexeddb/auto';
import {
  resolveSkillDefinitionBySlug,
  resolveLatestPublishedVersion,
  ensureUniqueSkillSlug,
  ensureUniqueInstanceKey,
  ensureSingleDefaultInstance,
  electNewDefaultInstance,
  copyCompatibleBindings,
  type OrchestrationHelperDeps,
  type CopyBindingsDeps,
} from '@/lib/skills/skill-orchestration-helpers';
import {
  DuplicateSkillSlugError,
  MissingSkillDefinitionError,
  DuplicateInstanceKeyError,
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

describe.each(['dexie', 'in-memory'] as const)('skill-orchestration-helpers [%s]', (backend) => {
  let testDeps: TestDeps;
  let deps: OrchestrationHelperDeps;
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
      transactionRunner: testDeps.transactionRunner,
    };
  });

  afterEach(async () => {
    await testDeps.cleanup();
  });

  describe('resolveSkillDefinitionBySlug', () => {
    it('returns the definition when slug exists', async () => {
      const def = makeDefinition({ slug: 'email-sender' });
      await deps.definitionRepo.put(def);

      const result = await resolveSkillDefinitionBySlug(deps, 'default', 'email-sender');
      expect(result.id).toBe(def.id);
    });

    it('throws MissingSkillDefinitionError when slug does not exist', async () => {
      await expect(
        resolveSkillDefinitionBySlug(deps, 'default', 'nonexistent'),
      ).rejects.toThrow(MissingSkillDefinitionError);
    });
  });

  describe('resolveLatestPublishedVersion', () => {
    it('returns the most recent ready version', async () => {
      const def = makeDefinition();
      await deps.definitionRepo.put(def);

      const v1 = makeVersion(def.id, { version: '1.0.0', status: 'ready', createdAt: '2025-01-14T10:00:00.000Z' as IsoDateString });
      const v2 = makeVersion(def.id, { version: '2.0.0', status: 'ready', createdAt: '2025-01-15T10:00:00.000Z' as IsoDateString });
      const v3 = makeVersion(def.id, { version: '3.0.0', status: 'draft', createdAt: '2025-01-16T10:00:00.000Z' as IsoDateString });
      await deps.versionRepo.put(v1);
      await deps.versionRepo.put(v2);
      await deps.versionRepo.put(v3);

      const result = await resolveLatestPublishedVersion(deps, def.id);
      expect(result.id).toBe(v2.id);
    });

    it('falls back to newest version when no ready versions exist', async () => {
      const def = makeDefinition();
      await deps.definitionRepo.put(def);

      const v1 = makeVersion(def.id, { version: '1.0.0', status: 'draft', createdAt: '2025-01-14T10:00:00.000Z' as IsoDateString });
      await deps.versionRepo.put(v1);

      const result = await resolveLatestPublishedVersion(deps, def.id);
      expect(result.id).toBe(v1.id);
    });

    it('throws when no versions exist', async () => {
      const defId = idGen();
      await expect(
        resolveLatestPublishedVersion(deps, defId),
      ).rejects.toThrow(MissingSkillDefinitionError);
    });
  });

  describe('ensureUniqueSkillSlug', () => {
    it('succeeds when slug does not exist', async () => {
      await expect(ensureUniqueSkillSlug(deps, 'default', 'new-slug')).resolves.toBeUndefined();
    });

    it('throws DuplicateSkillSlugError with correct fields', async () => {
      const def = makeDefinition({ slug: 'taken-slug' });
      await deps.definitionRepo.put(def);

      try {
        await ensureUniqueSkillSlug(deps, 'default', 'taken-slug');
        expect.fail('should have thrown');
      } catch (err) {
        expect(err).toBeInstanceOf(DuplicateSkillSlugError);
        const e = err as DuplicateSkillSlugError;
        expect(e.slug).toBe('taken-slug');
        expect(e.workspaceId).toBe('default');
        expect(e.existingDefinitionId).toBe(def.id);
      }
    });
  });

  describe('ensureUniqueInstanceKey', () => {
    it('succeeds when instanceKey does not exist', async () => {
      await expect(ensureUniqueInstanceKey(deps, 'default', 'new-key')).resolves.toBeUndefined();
    });

    it('throws DuplicateInstanceKeyError when key is taken', async () => {
      const def = makeDefinition();
      await deps.definitionRepo.put(def);
      const ver = makeVersion(def.id);
      await deps.versionRepo.put(ver);
      const inst = makeInstance(def.id, ver.id, { instanceKey: 'taken-key' });
      await deps.instanceRepo.put(inst);

      await expect(
        ensureUniqueInstanceKey(deps, 'default', 'taken-key'),
      ).rejects.toThrow(DuplicateInstanceKeyError);
    });
  });

  describe('ensureSingleDefaultInstance', () => {
    it('auto-defaults the first instance when isDefault is undefined', async () => {
      const def = makeDefinition();
      await deps.definitionRepo.put(def);

      const newInstanceId = idGen();
      const result = await ensureSingleDefaultInstance(deps, def.id, newInstanceId, undefined, tsGen);
      expect(result).toBe(true);

      const updatedDef = await deps.definitionRepo.get(def.id);
      expect(updatedDef?.defaultInstanceId).toBe(newInstanceId);
    });

    it('swaps default when isDefault=true and another default exists', async () => {
      const def = makeDefinition();
      await deps.definitionRepo.put(def);
      const ver = makeVersion(def.id);
      await deps.versionRepo.put(ver);

      const oldDefault = makeInstance(def.id, ver.id, { isDefault: true, instanceKey: 'old-default' });
      await deps.instanceRepo.put(oldDefault);

      const newInstanceId = idGen();
      const newInstance = makeInstance(def.id, ver.id, { id: newInstanceId, instanceKey: 'new-default' });
      await deps.instanceRepo.put(newInstance);

      const result = await ensureSingleDefaultInstance(deps, def.id, newInstanceId, true, tsGen);
      expect(result).toBe(true);

      // Old default should be cleared
      const oldUpdated = await deps.instanceRepo.get(oldDefault.id);
      expect(oldUpdated?.isDefault).toBe(false);

      // Definition should point to new default
      const updatedDef = await deps.definitionRepo.get(def.id);
      expect(updatedDef?.defaultInstanceId).toBe(newInstanceId);
    });

    it('does not set default when isDefault is explicitly false and a default exists', async () => {
      const def = makeDefinition();
      await deps.definitionRepo.put(def);
      const ver = makeVersion(def.id);
      await deps.versionRepo.put(ver);

      const oldDefault = makeInstance(def.id, ver.id, { isDefault: true, instanceKey: 'existing-default' });
      await deps.instanceRepo.put(oldDefault);

      const newInstanceId = idGen();
      const result = await ensureSingleDefaultInstance(deps, def.id, newInstanceId, false, tsGen);
      expect(result).toBe(false);

      // Old default untouched
      const oldUpdated = await deps.instanceRepo.get(oldDefault.id);
      expect(oldUpdated?.isDefault).toBe(true);
    });
  });

  describe('electNewDefaultInstance', () => {
    it('picks the most recently used active instance', async () => {
      const def = makeDefinition();
      await deps.definitionRepo.put(def);
      const ver = makeVersion(def.id);
      await deps.versionRepo.put(ver);

      const inst1 = makeInstance(def.id, ver.id, {
        instanceKey: 'inst-1',
        lastUsedAt: '2025-01-14T10:00:00.000Z' as IsoDateString,
      });
      const inst2 = makeInstance(def.id, ver.id, {
        instanceKey: 'inst-2',
        lastUsedAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      });
      await deps.instanceRepo.put(inst1);
      await deps.instanceRepo.put(inst2);

      const elected = await electNewDefaultInstance(deps, def.id, tsGen);
      expect(elected).toBe(inst2.id);

      const updatedInst = await deps.instanceRepo.get(inst2.id);
      expect(updatedInst?.isDefault).toBe(true);
    });

    it('returns null and clears definition default when no candidates remain', async () => {
      const def = makeDefinition({ defaultInstanceId: idGen() });
      await deps.definitionRepo.put(def);

      const result = await electNewDefaultInstance(deps, def.id, tsGen);
      expect(result).toBeNull();

      const updatedDef = await deps.definitionRepo.get(def.id);
      expect(updatedDef?.defaultInstanceId).toBeNull();
    });

    it('skips archived and disabled instances', async () => {
      const def = makeDefinition();
      await deps.definitionRepo.put(def);
      const ver = makeVersion(def.id);
      await deps.versionRepo.put(ver);

      const archived = makeInstance(def.id, ver.id, { instanceKey: 'archived', status: 'archived' });
      const disabled = makeInstance(def.id, ver.id, { instanceKey: 'disabled', status: 'disabled' });
      const active = makeInstance(def.id, ver.id, { instanceKey: 'active', status: 'ready' });
      await deps.instanceRepo.put(archived);
      await deps.instanceRepo.put(disabled);
      await deps.instanceRepo.put(active);

      const elected = await electNewDefaultInstance(deps, def.id, tsGen);
      expect(elected).toBe(active.id);
    });
  });

  describe('copyCompatibleBindings', () => {
    it('copies bindings whose requirementKey exists in target requirements', async () => {
      const def = makeDefinition();
      await deps.definitionRepo.put(def);
      const ver = makeVersion(def.id);
      await deps.versionRepo.put(ver);

      const source = makeInstance(def.id, ver.id, { instanceKey: 'source' });
      const target = makeInstance(def.id, ver.id, { instanceKey: 'target' });
      await deps.instanceRepo.put(source);
      await deps.instanceRepo.put(target);

      // Source has two bindings
      const binding1: SecretBinding = {
        id: idGen(),
        workspaceId: 'default',
        skillInstanceId: source.id,
        requirementKey: 'api-key',
        vaultSecretRef: 'vault:secret-1',
        status: 'active',
        lastValidatedAt: null,
        metadata: {},
        createdAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
        updatedAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      };
      const binding2: SecretBinding = {
        id: idGen(),
        workspaceId: 'default',
        skillInstanceId: source.id,
        requirementKey: 'webhook-token',
        vaultSecretRef: 'vault:secret-2',
        status: 'active',
        lastValidatedAt: null,
        metadata: {},
        createdAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
        updatedAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      };
      await testDeps.secretBindingRepo.put(binding1);
      await testDeps.secretBindingRepo.put(binding2);

      // Source version has both api-key and webhook-token requirements
      const sourceReqs: SecretRequirementDefinition[] = [
        { key: 'api-key', label: 'API Key', description: '', required: true, secretKind: 'api_key', allowReuseAcrossInstances: true, metadata: {} },
        { key: 'webhook-token', label: 'Webhook', description: '', required: true, secretKind: 'token', allowReuseAcrossInstances: false, metadata: {} },
      ];

      // Target version only needs api-key
      const targetReqs: SecretRequirementDefinition[] = [
        { key: 'api-key', label: 'API Key', description: '', required: true, secretKind: 'api_key', allowReuseAcrossInstances: true, metadata: {} },
      ];

      const copyDeps: CopyBindingsDeps = {
        ...deps,
        secretBindingRepo: testDeps.secretBindingRepo,
        idGen,
        tsGen,
      };

      const copied = await copyCompatibleBindings(copyDeps, source.id, target.id, sourceReqs, targetReqs);
      expect(copied).toHaveLength(1);
      expect(copied[0].requirementKey).toBe('api-key');
      expect(copied[0].vaultSecretRef).toBe('vault:secret-1');
      expect(copied[0].skillInstanceId).toBe(target.id);
    });

    it('skips inactive bindings from source', async () => {
      const def = makeDefinition();
      await deps.definitionRepo.put(def);
      const ver = makeVersion(def.id);
      await deps.versionRepo.put(ver);

      const source = makeInstance(def.id, ver.id, { instanceKey: 'source2' });
      const target = makeInstance(def.id, ver.id, { instanceKey: 'target2' });
      await deps.instanceRepo.put(source);
      await deps.instanceRepo.put(target);

      const invalidBinding: SecretBinding = {
        id: idGen(),
        workspaceId: 'default',
        skillInstanceId: source.id,
        requirementKey: 'api-key',
        vaultSecretRef: 'vault:secret-1',
        status: 'invalid',
        lastValidatedAt: null,
        metadata: {},
        createdAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
        updatedAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      };
      await testDeps.secretBindingRepo.put(invalidBinding);

      const sourceReqs: SecretRequirementDefinition[] = [
        { key: 'api-key', label: 'API Key', description: '', required: true, secretKind: 'api_key', allowReuseAcrossInstances: true, metadata: {} },
      ];
      const targetReqs: SecretRequirementDefinition[] = [
        { key: 'api-key', label: 'API Key', description: '', required: true, secretKind: 'api_key', allowReuseAcrossInstances: true, metadata: {} },
      ];

      const copyDeps: CopyBindingsDeps = { ...deps, secretBindingRepo: testDeps.secretBindingRepo, idGen, tsGen };
      const copied = await copyCompatibleBindings(copyDeps, source.id, target.id, sourceReqs, targetReqs);
      expect(copied).toHaveLength(0);
    });

    it('skips bindings where source and target secretKind differ', async () => {
      const def = makeDefinition();
      await deps.definitionRepo.put(def);
      const ver = makeVersion(def.id);
      await deps.versionRepo.put(ver);

      const source = makeInstance(def.id, ver.id, { instanceKey: 'source3' });
      const target = makeInstance(def.id, ver.id, { instanceKey: 'target3' });
      await deps.instanceRepo.put(source);
      await deps.instanceRepo.put(target);

      const binding: SecretBinding = {
        id: idGen(),
        workspaceId: 'default',
        skillInstanceId: source.id,
        requirementKey: 'api-key',
        vaultSecretRef: 'vault:secret-1',
        status: 'active',
        lastValidatedAt: null,
        metadata: {},
        createdAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
        updatedAt: '2025-01-15T10:00:00.000Z' as IsoDateString,
      };
      await testDeps.secretBindingRepo.put(binding);

      // Source defines api-key as 'token', target defines it as 'api_key' — mismatch
      const sourceReqs: SecretRequirementDefinition[] = [
        { key: 'api-key', label: 'API Key', description: '', required: true, secretKind: 'token', allowReuseAcrossInstances: true, metadata: {} },
      ];
      const targetReqs: SecretRequirementDefinition[] = [
        { key: 'api-key', label: 'API Key', description: '', required: true, secretKind: 'api_key', allowReuseAcrossInstances: true, metadata: {} },
      ];

      const copyDeps: CopyBindingsDeps = { ...deps, secretBindingRepo: testDeps.secretBindingRepo, idGen, tsGen };
      const copied = await copyCompatibleBindings(copyDeps, source.id, target.id, sourceReqs, targetReqs);
      expect(copied).toHaveLength(0);
    });
  });
});
