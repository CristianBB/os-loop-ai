import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ts, ts2, makeId } from '../db/db-test-helpers';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import type { SecretBinding } from '@/types/secret-binding';
import type { SkillManifest } from '@/types/skill-manifest';
import type { IsoDateString } from '@/types';
import {
  getSkillFamilyList,
  getSkillFamilyDetail,
  getSkillVersionList,
  getSkillInstanceList,
  buildInstanceUpgradeResult,
} from '@/lib/skills/skill-query-service';
import { createTestDeps, type TestDeps } from './create-test-deps';

const fullManifest: SkillManifest = {
  schemaVersion: '2.0',
  capabilities: ['summarize'],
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

function makeDef(overrides: Partial<SkillDefinition> & { id: ReturnType<typeof makeId>; slug: string }): SkillDefinition {
  return {
    workspaceId: 'default',
    displayName: overrides.slug,
    description: 'Test skill',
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

function makeVer(overrides: Partial<SkillVersion> & { id: ReturnType<typeof makeId>; skillDefinitionId: ReturnType<typeof makeId>; version: string }): SkillVersion {
  return {
    workspaceId: 'default',
    status: 'ready',
    manifest: fullManifest,
    moduleSource: 'export async function execute() { return { result: "ok" }; }',
    compiledModule: null,
    uiModuleSource: null,
    configSchema: null,
    secretRequirements: [],
    capabilitySummary: ['summarize'],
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

function makeInst(overrides: Partial<SkillInstance> & { id: ReturnType<typeof makeId>; skillDefinitionId: ReturnType<typeof makeId>; instanceKey: string }): SkillInstance {
  return {
    workspaceId: 'default',
    selectedVersionId: makeId(99),
    displayName: overrides.instanceKey,
    purpose: null,
    status: 'ready',
    isDefault: false,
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

function makeBinding(overrides: Partial<SecretBinding> & { id: ReturnType<typeof makeId>; skillInstanceId: ReturnType<typeof makeId>; requirementKey: string }): SecretBinding {
  return {
    workspaceId: 'default',
    vaultSecretRef: 'secret-ref',
    status: 'active',
    lastValidatedAt: null,
    metadata: {},
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

describe.each(['dexie', 'in-memory'] as const)('skill-query-service [%s]', (backend) => {
  let testDeps: TestDeps;
  let deps: Parameters<typeof getSkillFamilyList>[0];

  beforeEach(() => {
    testDeps = createTestDeps(backend);
    deps = {
      definitionRepo: testDeps.definitionRepo,
      versionRepo: testDeps.versionRepo,
      instanceRepo: testDeps.instanceRepo,
      secretBindingRepo: testDeps.secretBindingRepo,
    };
  });

  afterEach(async () => {
    await testDeps.cleanup();
  });

  describe('getSkillFamilyList', () => {
    it('returns empty array for empty workspace', async () => {
      const result = await getSkillFamilyList(deps, 'default');
      expect(result).toEqual([]);
    });

    it('returns one family per definition', async () => {
      await deps.definitionRepo.put(makeDef({ id: makeId(1), slug: 'email-mgr' }));
      await deps.definitionRepo.put(makeDef({ id: makeId(2), slug: 'calendar-mgr' }));

      const result = await getSkillFamilyList(deps, 'default');
      expect(result).toHaveLength(2);
      expect(result.map((r) => r.slug).sort()).toEqual(['calendar-mgr', 'email-mgr']);
    });

    it('filters out archived definitions', async () => {
      await deps.definitionRepo.put(makeDef({ id: makeId(1), slug: 'active-skill' }));
      await deps.definitionRepo.put(makeDef({ id: makeId(2), slug: 'archived-skill', lifecycleStatus: 'archived' }));

      const result = await getSkillFamilyList(deps, 'default');
      expect(result).toHaveLength(1);
      expect(result[0].slug).toBe('active-skill');
    });

    it('resolves latest version string from latestVersionId', async () => {
      const verId = makeId(10);
      await deps.definitionRepo.put(makeDef({ id: makeId(1), slug: 'my-skill', latestVersionId: verId }));
      await deps.versionRepo.put(makeVer({ id: verId, skillDefinitionId: makeId(1), version: '2.3.1' }));

      const result = await getSkillFamilyList(deps, 'default');
      expect(result[0].latestVersion).toBe('2.3.1');
    });

    it('counts instances by status', async () => {
      const defId = makeId(1);
      await deps.definitionRepo.put(makeDef({ id: defId, slug: 'multi-inst' }));
      await deps.instanceRepo.put(makeInst({ id: makeId(10), skillDefinitionId: defId, instanceKey: 'inst-a', status: 'ready' }));
      await deps.instanceRepo.put(makeInst({ id: makeId(11), skillDefinitionId: defId, instanceKey: 'inst-b', status: 'ready' }));
      await deps.instanceRepo.put(makeInst({ id: makeId(12), skillDefinitionId: defId, instanceKey: 'inst-c', status: 'needs_reconfiguration' }));
      await deps.instanceRepo.put(makeInst({ id: makeId(13), skillDefinitionId: defId, instanceKey: 'inst-d', status: 'disabled' }));

      const result = await getSkillFamilyList(deps, 'default');
      expect(result[0].instanceCount).toBe(4);
      expect(result[0].readyInstanceCount).toBe(2);
      expect(result[0].needsReconfigurationInstanceCount).toBe(1);
    });

    it('filters by workspace', async () => {
      await deps.definitionRepo.put(makeDef({ id: makeId(1), slug: 'skill-a', workspaceId: 'ws-1' }));
      await deps.definitionRepo.put(makeDef({ id: makeId(2), slug: 'skill-b', workspaceId: 'ws-2' }));

      const result = await getSkillFamilyList(deps, 'ws-1');
      expect(result).toHaveLength(1);
      expect(result[0].slug).toBe('skill-a');
    });

    it('includes sourceType and updatedAt from definition', async () => {
      await deps.definitionRepo.put(makeDef({ id: makeId(1), slug: 'gen-skill', sourceType: 'generated', updatedAt: ts2 }));

      const result = await getSkillFamilyList(deps, 'default');
      expect(result[0].sourceType).toBe('generated');
      expect(result[0].updatedAt).toBe(ts2);
    });
  });

  describe('getSkillFamilyDetail', () => {
    it('returns complete detail view with versions and instances', async () => {
      const defId = makeId(1);
      const verId1 = makeId(10);
      const verId2 = makeId(11);
      const instId = makeId(20);

      await deps.definitionRepo.put(makeDef({ id: defId, slug: 'email-mgr', latestVersionId: verId2, defaultInstanceId: instId }));
      await deps.versionRepo.put(makeVer({ id: verId1, skillDefinitionId: defId, version: '1.0.0', changelog: 'Initial' }));
      await deps.versionRepo.put(makeVer({
        id: verId2,
        skillDefinitionId: defId,
        version: '1.1.0',
        secretRequirements: [{ key: 'api-key', label: 'API Key', description: null, required: true, secretKind: 'api_key', allowReuseAcrossInstances: false, metadata: {} }],
      }));
      await deps.instanceRepo.put(makeInst({ id: instId, skillDefinitionId: defId, instanceKey: 'default', selectedVersionId: verId2, isDefault: true, status: 'ready' }));

      const detail = await getSkillFamilyDetail(deps, 'default', defId);

      expect(detail.family.slug).toBe('email-mgr');
      expect(detail.versions).toHaveLength(2);
      expect(detail.instances).toHaveLength(1);
      expect(detail.instances[0].selectedVersion).toBe('1.1.0');
      expect(detail.secretRequirementsByVersion[verId2]).toHaveLength(1);
      expect(detail.defaultInstanceId).toBe(instId);
    });

    it('computes missing secret requirement count for instances', async () => {
      const defId = makeId(1);
      const verId = makeId(10);
      const instId = makeId(20);

      await deps.definitionRepo.put(makeDef({ id: defId, slug: 'needs-secrets', latestVersionId: verId }));
      await deps.versionRepo.put(makeVer({
        id: verId,
        skillDefinitionId: defId,
        version: '1.0.0',
        secretRequirements: [
          { key: 'token-a', label: 'Token A', description: null, required: true, secretKind: 'api_key', allowReuseAcrossInstances: false, metadata: {} },
          { key: 'token-b', label: 'Token B', description: null, required: true, secretKind: 'api_key', allowReuseAcrossInstances: false, metadata: {} },
          { key: 'optional', label: 'Optional', description: null, required: false, secretKind: 'generic', allowReuseAcrossInstances: false, metadata: {} },
        ],
      }));
      await deps.instanceRepo.put(makeInst({ id: instId, skillDefinitionId: defId, instanceKey: 'default', selectedVersionId: verId }));
      // Only bind one of two required secrets
      await deps.secretBindingRepo.put(makeBinding({ id: makeId(30), skillInstanceId: instId, requirementKey: 'token-a' }));

      const detail = await getSkillFamilyDetail(deps, 'default', defId);
      expect(detail.instances[0].missingSecretRequirementCount).toBe(1); // token-b is missing
    });

    it('computes missing config requirement count for instances', async () => {
      const defId = makeId(1);
      const verId = makeId(10);
      const instId = makeId(20);

      await deps.definitionRepo.put(makeDef({ id: defId, slug: 'needs-config', latestVersionId: verId }));
      await deps.versionRepo.put(makeVer({
        id: verId,
        skillDefinitionId: defId,
        version: '1.0.0',
        configSchema: {
          type: 'object',
          required: ['apiUrl', 'apiKey', 'region'],
          properties: {
            apiUrl: { type: 'string' },
            apiKey: { type: 'string' },
            region: { type: 'string' },
          },
        },
      }));
      await deps.instanceRepo.put(makeInst({
        id: instId,
        skillDefinitionId: defId,
        instanceKey: 'default',
        selectedVersionId: verId,
        configValues: { apiUrl: 'https://api.example.com' }, // missing apiKey and region
      }));

      const detail = await getSkillFamilyDetail(deps, 'default', defId);
      expect(detail.instances[0].missingConfigRequirementCount).toBe(2);
    });
  });

  describe('getSkillVersionList', () => {
    it('returns versions for a definition', async () => {
      const defId = makeId(1);
      await deps.versionRepo.put(makeVer({ id: makeId(10), skillDefinitionId: defId, version: '1.0.0', createdAt: ts }));
      await deps.versionRepo.put(makeVer({ id: makeId(11), skillDefinitionId: defId, version: '1.1.0', createdAt: ts2, changelog: 'Bug fix' }));

      const versions = await getSkillVersionList(deps, defId);
      expect(versions).toHaveLength(2);
      expect(versions[0].version).toBe('1.1.0'); // sorted by createdAt desc
      expect(versions[0].changelog).toBe('Bug fix');
      expect(versions[1].version).toBe('1.0.0');
    });
  });

  describe('getSkillInstanceList', () => {
    it('returns instances with missing requirement counts', async () => {
      const defId = makeId(1);
      const verId = makeId(10);
      const instId = makeId(20);

      await deps.versionRepo.put(makeVer({
        id: verId,
        skillDefinitionId: defId,
        version: '1.0.0',
        secretRequirements: [
          { key: 'api-key', label: 'API Key', description: null, required: true, secretKind: 'api_key', allowReuseAcrossInstances: false, metadata: {} },
        ],
      }));
      await deps.instanceRepo.put(makeInst({
        id: instId,
        skillDefinitionId: defId,
        instanceKey: 'default',
        selectedVersionId: verId,
        isDefault: true,
      }));

      const instances = await getSkillInstanceList(deps, defId);
      expect(instances).toHaveLength(1);
      expect(instances[0].instanceKey).toBe('default');
      expect(instances[0].isDefault).toBe(true);
      expect(instances[0].missingSecretRequirementCount).toBe(1);
      expect(instances[0].selectedVersion).toBe('1.0.0');
    });
  });

  describe('buildInstanceUpgradeResult', () => {
    it('returns clean upgrade result when versions are compatible', async () => {
      const defId = makeId(1);
      const oldVerId = makeId(10);
      const newVerId = makeId(11);
      const instId = makeId(20);

      await deps.definitionRepo.put(makeDef({ id: defId, slug: 'upgrade-test' }));
      await deps.versionRepo.put(makeVer({
        id: oldVerId,
        skillDefinitionId: defId,
        version: '1.0.0',
        secretRequirements: [
          { key: 'api-key', label: 'API Key', description: null, required: true, secretKind: 'api_key', allowReuseAcrossInstances: false, metadata: {} },
        ],
      }));
      await deps.versionRepo.put(makeVer({
        id: newVerId,
        skillDefinitionId: defId,
        version: '1.1.0',
        secretRequirements: [
          { key: 'api-key', label: 'API Key', description: null, required: true, secretKind: 'api_key', allowReuseAcrossInstances: false, metadata: {} },
        ],
      }));
      await deps.instanceRepo.put(makeInst({
        id: instId,
        skillDefinitionId: defId,
        instanceKey: 'default',
        selectedVersionId: oldVerId,
      }));
      await deps.secretBindingRepo.put(makeBinding({ id: makeId(30), skillInstanceId: instId, requirementKey: 'api-key' }));

      const result = await buildInstanceUpgradeResult(deps, instId, newVerId);
      expect(result.resultingStatus).toBe('ready');
      expect(result.userActionRequired).toBe(false);
      expect(result.preservedBindingKeys).toContain('api-key');
      expect(result.missingRequirementKeys).toHaveLength(0);
    });

    it('returns needs_reconfiguration when new version adds required secrets', async () => {
      const defId = makeId(1);
      const oldVerId = makeId(10);
      const newVerId = makeId(11);
      const instId = makeId(20);

      await deps.definitionRepo.put(makeDef({ id: defId, slug: 'upgrade-test' }));
      await deps.versionRepo.put(makeVer({
        id: oldVerId,
        skillDefinitionId: defId,
        version: '1.0.0',
        secretRequirements: [],
      }));
      await deps.versionRepo.put(makeVer({
        id: newVerId,
        skillDefinitionId: defId,
        version: '2.0.0',
        secretRequirements: [
          { key: 'new-token', label: 'New Token', description: null, required: true, secretKind: 'token', allowReuseAcrossInstances: false, metadata: {} },
        ],
        configSchema: { type: 'object', required: ['newField'], properties: { newField: { type: 'string' } } },
      }));
      await deps.instanceRepo.put(makeInst({
        id: instId,
        skillDefinitionId: defId,
        instanceKey: 'default',
        selectedVersionId: oldVerId,
        configValues: {},
      }));

      const result = await buildInstanceUpgradeResult(deps, instId, newVerId);
      expect(result.resultingStatus).toBe('needs_reconfiguration');
      expect(result.userActionRequired).toBe(true);
      expect(result.missingRequirementKeys).toContain('new-token');
      expect(result.missingConfigKeys).toContain('newField');
    });

    it('detects invalidated bindings when secret kind changes', async () => {
      const defId = makeId(1);
      const oldVerId = makeId(10);
      const newVerId = makeId(11);
      const instId = makeId(20);

      await deps.definitionRepo.put(makeDef({ id: defId, slug: 'upgrade-test' }));
      await deps.versionRepo.put(makeVer({
        id: oldVerId,
        skillDefinitionId: defId,
        version: '1.0.0',
        secretRequirements: [
          { key: 'auth', label: 'Auth', description: null, required: true, secretKind: 'token', allowReuseAcrossInstances: false, metadata: {} },
        ],
      }));
      await deps.versionRepo.put(makeVer({
        id: newVerId,
        skillDefinitionId: defId,
        version: '2.0.0',
        secretRequirements: [
          { key: 'auth', label: 'Auth', description: null, required: true, secretKind: 'oauth_client', allowReuseAcrossInstances: false, metadata: {} },
        ],
      }));
      await deps.instanceRepo.put(makeInst({
        id: instId,
        skillDefinitionId: defId,
        instanceKey: 'default',
        selectedVersionId: oldVerId,
      }));
      await deps.secretBindingRepo.put(makeBinding({ id: makeId(30), skillInstanceId: instId, requirementKey: 'auth' }));

      const result = await buildInstanceUpgradeResult(deps, instId, newVerId);
      expect(result.invalidatedBindingKeys).toContain('auth');
      expect(result.resultingStatus).toBe('needs_reconfiguration');
    });
  });
});
