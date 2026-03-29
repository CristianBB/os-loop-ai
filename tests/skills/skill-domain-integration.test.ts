import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import 'fake-indexeddb/auto';
import { createSkillDefinition } from '@/lib/skills/skill-definition-service';
import { createSkillVersion, publishSkillVersion } from '@/lib/skills/skill-version-service';
import { createSkillInstance, switchSkillInstanceVersion } from '@/lib/skills/skill-instance-service';
import { normalizeDuplicateSkillDefinitions } from '@/lib/skills/skill-normalization-service';
import { getSkillFamilyList, getSkillFamilyDetail } from '@/lib/skills/skill-query-service';
import { resolveRunnableSkillInstance } from '@/lib/skills/skill-orchestration-service';
import { AmbiguousSkillInstanceResolutionError } from '@/lib/skills/skill-errors';
import type { UUIDv7, IsoDateString, SkillManifest } from '@/types';
import type { SkillDefinition } from '@/types/skill-definition';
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

const mockToolRegistry = { resolve: () => undefined, list: () => [], get: () => undefined } as unknown as ToolRegistry;

describe.each(['dexie', 'in-memory'] as const)('skill-domain-integration [%s]', (backend) => {
  let testDeps: TestDeps;
  let idGen: () => UUIDv7;
  let tsGen: () => IsoDateString;

  beforeEach(() => {
    testDeps = createTestDeps(backend);
    idGen = testDeps.idGen;
    tsGen = testDeps.tsGen;
  });

  afterEach(async () => {
    await testDeps.cleanup();
  });

  const baseDeps = () => ({
    definitionRepo: testDeps.definitionRepo,
    versionRepo: testDeps.versionRepo,
    instanceRepo: testDeps.instanceRepo,
    idGen,
    tsGen,
    transactionRunner: testDeps.transactionRunner,
  });
  const queryDeps = () => ({
    definitionRepo: testDeps.definitionRepo,
    versionRepo: testDeps.versionRepo,
    instanceRepo: testDeps.instanceRepo,
    secretBindingRepo: testDeps.secretBindingRepo,
  });
  const orchDeps = () => ({
    definitionRepo: testDeps.definitionRepo,
    versionRepo: testDeps.versionRepo,
    instanceRepo: testDeps.instanceRepo,
    secretBindingRepo: testDeps.secretBindingRepo,
    normalizationAuditRepo: testDeps.normalizationAuditRepo,
    idGen,
    tsGen,
    transactionRunner: testDeps.transactionRunner,
  });
  const verDeps = () => ({
    definitionRepo: testDeps.definitionRepo,
    versionRepo: testDeps.versionRepo,
    toolRegistry: mockToolRegistry,
    idGen,
    tsGen,
  });
  const instDeps = () => ({
    definitionRepo: testDeps.definitionRepo,
    versionRepo: testDeps.versionRepo,
    instanceRepo: testDeps.instanceRepo,
    secretBindingRepo: testDeps.secretBindingRepo,
    idGen,
    tsGen,
    transactionRunner: testDeps.transactionRunner,
  });

  // 1. Duplicate same-slug → one family
  it('normalizes duplicate same-slug definitions into one family', async () => {
    const now = tsGen();

    // Manually insert two definitions with the same slug (simulating corruption)
    const def1: SkillDefinition = {
      id: idGen(),
      workspaceId: 'default',
      slug: 'email-sender',
      displayName: 'Email Sender (Old)',
      description: 'Old version',
      sourceType: 'local',
      lifecycleStatus: 'ready',
      latestVersionId: null,
      defaultInstanceId: null,
      tags: [],
      archivedAt: null,
      metadata: {},
      createdAt: now,
      updatedAt: now,
    };

    const def2: SkillDefinition = {
      id: idGen(),
      workspaceId: 'default',
      slug: 'email-sender',
      displayName: 'Email Sender (New)',
      description: 'New version',
      sourceType: 'local',
      lifecycleStatus: 'ready',
      latestVersionId: null,
      defaultInstanceId: null,
      tags: [],
      archivedAt: null,
      metadata: {},
      createdAt: now,
      updatedAt: '2025-02-01T00:00:00.000Z' as IsoDateString,
    };

    await testDeps.definitionRepo.bulkPut([def1, def2]);

    // Give def2 a version so it becomes canonical
    await createSkillVersion(verDeps(), {
      skillDefinitionId: def2.id,
      version: '1.0.0',
      manifest: fullManifest,
      moduleSource: 'export async function execute() { return "ok"; }',
      createdBy: 'user',
    });

    // Normalize
    const result = await normalizeDuplicateSkillDefinitions(
      { ...orchDeps() },
      'default',
    );

    expect(result.duplicateGroupsFound).toBe(1);
    expect(result.auditRecords).toHaveLength(1);

    // Query should return exactly one family
    const families = await getSkillFamilyList(queryDeps(), 'default');
    expect(families).toHaveLength(1);
    expect(families[0].slug).toBe('email-sender');
  });

  // 2. Versions in detail, not duplicates
  it('shows multiple versions under one family, not as separate entries', async () => {
    const { definition, version: v1 } = await createSkillDefinition(baseDeps(), {
      slug: 'translator',
      displayName: 'Translator',
      description: 'Translates text',
      sourceType: 'local',
      initialVersion: {
        version: '1.0.0',
        manifest: fullManifest,
        moduleSource: 'export async function execute() { return "v1"; }',
        createdBy: 'user',
      },
    });

    // Add a second version
    const v2 = await createSkillVersion(verDeps(), {
      skillDefinitionId: definition.id,
      version: '2.0.0',
      manifest: fullManifest,
      moduleSource: 'export async function execute() { return "v2"; }',
      createdBy: 'user',
    });

    // Family list: still one entry
    const families = await getSkillFamilyList(queryDeps(), 'default');
    expect(families).toHaveLength(1);
    expect(families[0].slug).toBe('translator');

    // Family detail: two versions
    const detail = await getSkillFamilyDetail(queryDeps(), 'default', definition.id);
    expect(detail.versions).toHaveLength(2);
    const versionStrings = detail.versions.map((v) => v.version).sort();
    expect(versionStrings).toEqual(['1.0.0', '2.0.0']);
  });

  // 3. Multiple instances under one family
  it('shows multiple instances under one family', async () => {
    const { definition, version } = await createSkillDefinition(baseDeps(), {
      slug: 'notifier',
      displayName: 'Notifier',
      description: 'Sends notifications',
      sourceType: 'local',
      initialVersion: {
        version: '1.0.0',
        manifest: fullManifest,
        moduleSource: 'export async function execute() { return "ok"; }',
        createdBy: 'user',
      },
    });

    // Publish the version so instances can use it
    await publishSkillVersion(verDeps(), version!.id);

    // Create two instances
    const inst1 = await createSkillInstance(instDeps(), {
      skillDefinitionId: definition.id,
      selectedVersionId: version!.id,
      instanceKey: 'notifier-slack',
      displayName: 'Slack Notifier',
      purpose: 'Slack notifications',
    });

    const inst2 = await createSkillInstance(instDeps(), {
      skillDefinitionId: definition.id,
      selectedVersionId: version!.id,
      instanceKey: 'notifier-email',
      displayName: 'Email Notifier',
      purpose: 'Email notifications',
    });

    // Family detail shows both instances
    const detail = await getSkillFamilyDetail(queryDeps(), 'default', definition.id);
    expect(detail.instances).toHaveLength(2);
    const instanceKeys = detail.instances.map((i) => i.instanceKey).sort();
    expect(instanceKeys).toEqual(['notifier-email', 'notifier-slack']);

    // Family list shows correct instance count
    const families = await getSkillFamilyList(queryDeps(), 'default');
    expect(families).toHaveLength(1);
    expect(families[0].instanceCount).toBe(2);
  });

  // 4. Upgrade state on correct instance
  it('only the switched instance gets needs_reconfiguration status', async () => {
    const { definition, version: v1 } = await createSkillDefinition(baseDeps(), {
      slug: 'data-fetcher',
      displayName: 'Data Fetcher',
      description: 'Fetches data',
      sourceType: 'local',
      initialVersion: {
        version: '1.0.0',
        manifest: fullManifest,
        moduleSource: 'export async function execute() { return "ok"; }',
        secretRequirements: [
          { key: 'api-key', label: 'API Key', description: null, required: true, secretKind: 'api_key', allowReuseAcrossInstances: false, metadata: {} },
        ],
        createdBy: 'user',
      },
    });

    await publishSkillVersion(verDeps(), v1!.id);

    // Create v2 with a NEW required secret
    const v2 = await createSkillVersion(verDeps(), {
      skillDefinitionId: definition.id,
      version: '2.0.0',
      manifest: fullManifest,
      moduleSource: 'export async function execute() { return "v2"; }',
      secretRequirements: [
        { key: 'api-key', label: 'API Key', description: null, required: true, secretKind: 'api_key', allowReuseAcrossInstances: false, metadata: {} },
        { key: 'webhook-secret', label: 'Webhook Secret', description: null, required: true, secretKind: 'token', allowReuseAcrossInstances: false, metadata: {} },
      ],
      createdBy: 'user',
    });
    await publishSkillVersion(verDeps(), v2.id);

    // Create two instances on v1
    const instA = await createSkillInstance(instDeps(), {
      skillDefinitionId: definition.id,
      selectedVersionId: v1!.id,
      instanceKey: 'fetcher-a',
      displayName: 'Fetcher A',
    });

    const instB = await createSkillInstance(instDeps(), {
      skillDefinitionId: definition.id,
      selectedVersionId: v1!.id,
      instanceKey: 'fetcher-b',
      displayName: 'Fetcher B',
    });

    // Bind api-key for instA
    await testDeps.secretBindingRepo.put({
      id: idGen(),
      workspaceId: 'default',
      skillInstanceId: instA.id,
      requirementKey: 'api-key',
      vaultSecretRef: 'vault://secret-1',
      status: 'active',
      lastValidatedAt: tsGen(),
      metadata: {},
      createdAt: tsGen(),
      updatedAt: tsGen(),
    });

    // Switch only instA to v2 (which requires webhook-secret)
    const { compatibility } = await switchSkillInstanceVersion(instDeps(), instA.id, v2.id);

    expect(compatibility.resultingInstanceStatus).toBe('needs_reconfiguration');
    expect(compatibility.missingRequirements).toContain('webhook-secret');
    expect(compatibility.preservedBindings).toContain('api-key');

    // Verify instA is needs_reconfiguration
    const updatedA = await testDeps.instanceRepo.get(instA.id);
    expect(updatedA!.status).toBe('needs_reconfiguration');

    // Verify instB is untouched (still configuring — its original status)
    const updatedB = await testDeps.instanceRepo.get(instB.id);
    expect(updatedB!.status).not.toBe('needs_reconfiguration');
  });

  // 5. Ambiguous resolution blocked
  it('throws AmbiguousSkillInstanceResolutionError when two ready instances exist without default', async () => {
    const { definition, version } = await createSkillDefinition(baseDeps(), {
      slug: 'ambiguous-skill',
      displayName: 'Ambiguous Skill',
      description: 'Two instances, no default',
      sourceType: 'local',
      initialVersion: {
        version: '1.0.0',
        manifest: fullManifest,
        moduleSource: 'export async function execute() { return "ok"; }',
        createdBy: 'user',
      },
    });

    await publishSkillVersion(verDeps(), version!.id);

    // Create first instance (auto-default)
    const inst1 = await createSkillInstance(instDeps(), {
      skillDefinitionId: definition.id,
      selectedVersionId: version!.id,
      instanceKey: 'inst-1',
      displayName: 'Instance 1',
    });

    // Create second instance (explicitly not default)
    const inst2 = await createSkillInstance(instDeps(), {
      skillDefinitionId: definition.id,
      selectedVersionId: version!.id,
      instanceKey: 'inst-2',
      displayName: 'Instance 2',
      isDefault: false,
    });

    // Remove the default flag from inst1 to create ambiguity
    await testDeps.instanceRepo.put({ ...inst1, isDefault: false, updatedAt: tsGen() });
    // Also clear definition's defaultInstanceId
    const def = await testDeps.definitionRepo.get(definition.id);
    await testDeps.definitionRepo.put({ ...def!, defaultInstanceId: null, updatedAt: tsGen() });

    // Both instances need to be in a resolvable status (not 'disabled' or 'archived')
    // They start as 'configuring' — that's resolvable (not disabled/archived)

    await expect(
      resolveRunnableSkillInstance(orchDeps(), {
        workspaceId: 'default',
        slug: 'ambiguous-skill',
      }),
    ).rejects.toThrow(AmbiguousSkillInstanceResolutionError);
  });

  // 6. Migrated bindings on right instance
  it('preserves compatible bindings and invalidates incompatible ones on version switch', async () => {
    const { definition, version: v1 } = await createSkillDefinition(baseDeps(), {
      slug: 'binding-test',
      displayName: 'Binding Test',
      description: 'Tests binding migration',
      sourceType: 'local',
      initialVersion: {
        version: '1.0.0',
        manifest: fullManifest,
        moduleSource: 'export async function execute() { return "ok"; }',
        secretRequirements: [
          { key: 'db-password', label: 'DB Password', description: null, required: true, secretKind: 'password', allowReuseAcrossInstances: false, metadata: {} },
          { key: 'api-token', label: 'API Token', description: null, required: true, secretKind: 'token', allowReuseAcrossInstances: false, metadata: {} },
        ],
        createdBy: 'user',
      },
    });

    await publishSkillVersion(verDeps(), v1!.id);

    // v2 changes api-token from 'token' to 'api_key' (incompatible kind) and adds a new requirement
    const v2 = await createSkillVersion(verDeps(), {
      skillDefinitionId: definition.id,
      version: '2.0.0',
      manifest: fullManifest,
      moduleSource: 'export async function execute() { return "v2"; }',
      secretRequirements: [
        { key: 'db-password', label: 'DB Password', description: null, required: true, secretKind: 'password', allowReuseAcrossInstances: false, metadata: {} },
        { key: 'api-token', label: 'API Token', description: null, required: true, secretKind: 'api_key', allowReuseAcrossInstances: false, metadata: {} },
        { key: 'new-secret', label: 'New Secret', description: null, required: true, secretKind: 'generic', allowReuseAcrossInstances: false, metadata: {} },
      ],
      createdBy: 'user',
    });
    await publishSkillVersion(verDeps(), v2.id);

    // Create instance on v1
    const inst = await createSkillInstance(instDeps(), {
      skillDefinitionId: definition.id,
      selectedVersionId: v1!.id,
      instanceKey: 'binding-inst',
      displayName: 'Binding Instance',
    });

    // Bind both requirements
    await testDeps.secretBindingRepo.put({
      id: idGen(),
      workspaceId: 'default',
      skillInstanceId: inst.id,
      requirementKey: 'db-password',
      vaultSecretRef: 'vault://db-pass',
      status: 'active',
      lastValidatedAt: tsGen(),
      metadata: {},
      createdAt: tsGen(),
      updatedAt: tsGen(),
    });
    await testDeps.secretBindingRepo.put({
      id: idGen(),
      workspaceId: 'default',
      skillInstanceId: inst.id,
      requirementKey: 'api-token',
      vaultSecretRef: 'vault://api-tok',
      status: 'active',
      lastValidatedAt: tsGen(),
      metadata: {},
      createdAt: tsGen(),
      updatedAt: tsGen(),
    });

    // Switch to v2
    const { compatibility } = await switchSkillInstanceVersion(instDeps(), inst.id, v2.id);

    // db-password: same key + same kind → preserved
    expect(compatibility.preservedBindings).toContain('db-password');

    // api-token: same key but different kind (token → api_key) → invalidated
    expect(compatibility.invalidatedBindings).toContain('api-token');

    // new-secret: new required key, no existing binding → missing
    expect(compatibility.missingRequirements).toContain('new-secret');

    // Instance should need reconfiguration
    expect(compatibility.resultingInstanceStatus).toBe('needs_reconfiguration');

    // Verify the api-token binding was marked invalid in the DB
    const bindings = await testDeps.secretBindingRepo.getByInstanceId(inst.id);
    const apiTokenBinding = bindings.find((b) => b.requirementKey === 'api-token');
    expect(apiTokenBinding!.status).toBe('invalid');

    // Verify db-password binding is still active
    const dbPassBinding = bindings.find((b) => b.requirementKey === 'db-password');
    expect(dbPassBinding!.status).toBe('active');
  });
});
