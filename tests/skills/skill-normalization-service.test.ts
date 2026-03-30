import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import 'fake-indexeddb/auto';
import { createSkillDefinition, type SkillDefinitionServiceDeps } from '@/lib/skills/skill-definition-service';
import { createSkillVersion, publishSkillVersion, type SkillVersionServiceDeps } from '@/lib/skills/skill-version-service';
import { createSkillInstance, type SkillInstanceServiceDeps } from '@/lib/skills/skill-instance-service';
import { normalizeDuplicateSkillDefinitions, type SkillNormalizationDeps } from '@/lib/skills/skill-normalization-service';
import type { IsoDateString, UUIDv7, SkillManifest } from '@/types';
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

const mockToolRegistry = { resolve: () => undefined } as unknown as ToolRegistry;

describe.each(['dexie', 'in-memory'] as const)('skill-normalization-service [%s]', (backend) => {
  let testDeps: TestDeps;
  let idGen: () => UUIDv7;
  let tsGen: () => IsoDateString;
  let normDeps: SkillNormalizationDeps;

  beforeEach(() => {
    testDeps = createTestDeps(backend);
    idGen = testDeps.idGen;
    tsGen = testDeps.tsGen;
    normDeps = {
      definitionRepo: testDeps.definitionRepo,
      versionRepo: testDeps.versionRepo,
      instanceRepo: testDeps.instanceRepo,
      secretBindingRepo: testDeps.secretBindingRepo,
      normalizationAuditRepo: testDeps.normalizationAuditRepo,
      idGen,
      tsGen,
      transactionRunner: testDeps.transactionRunner,
    };
  });

  afterEach(async () => {
    await testDeps.cleanup();
  });

  it('returns zero when no duplicates exist', async () => {
    // Create two different slugs — no duplicates
    const defDeps: SkillDefinitionServiceDeps = {
      definitionRepo: testDeps.definitionRepo,
      versionRepo: testDeps.versionRepo,
      instanceRepo: testDeps.instanceRepo,
      idGen,
      tsGen,
      transactionRunner: testDeps.transactionRunner,
    };
    await createSkillDefinition(defDeps, {
      slug: 'skill-a',
      displayName: 'A',
      description: 'A',
      sourceType: 'local',
    });
    await createSkillDefinition(defDeps, {
      slug: 'skill-b',
      displayName: 'B',
      description: 'B',
      sourceType: 'local',
    });

    const result = await normalizeDuplicateSkillDefinitions(normDeps, 'default');
    expect(result.duplicateGroupsFound).toBe(0);
    expect(result.auditRecords).toHaveLength(0);
  });

  it('normalizes duplicate same-slug definitions correctly', async () => {
    const now = tsGen();

    // Manually insert two definitions with the same slug (simulating corruption)
    const def1: SkillDefinition = {
      id: idGen(),
      workspaceId: 'default',
      slug: 'email-manager',
      displayName: 'Email Manager (Old)',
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
      slug: 'email-manager',
      displayName: 'Email Manager (New)',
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

    // Add a version to def2 (making it the canonical — it has more versions)
    const verDeps: SkillVersionServiceDeps = {
      definitionRepo: testDeps.definitionRepo,
      versionRepo: testDeps.versionRepo,
      toolRegistry: mockToolRegistry,
      idGen,
      tsGen,
    };
    const ver = await createSkillVersion(verDeps, {
      skillDefinitionId: def2.id,
      version: '1.0.0',
      manifest: fullManifest,
      moduleSource: '',
      createdBy: 'user',
    });

    const result = await normalizeDuplicateSkillDefinitions(normDeps, 'default');

    expect(result.duplicateGroupsFound).toBe(1);
    expect(result.auditRecords).toHaveLength(1);

    const entry = result.auditRecords[0];
    expect(entry.canonicalSkillDefinitionId).toBe(def2.id); // def2 has versions
    expect(entry.archivedSkillDefinitionIds).toContain(def1.id);

    // Verify the archived definition
    const archivedDef = await testDeps.definitionRepo.get(def1.id);
    expect(archivedDef!.lifecycleStatus).toBe('archived');

    // Verify canonical still exists
    const canonicalDef = await testDeps.definitionRepo.get(def2.id);
    expect(canonicalDef!.lifecycleStatus).not.toBe('archived');
  });

  it('reattaches versions and instances from duplicates to canonical', async () => {
    const now = tsGen();

    const def1Id = idGen();
    const def2Id = idGen();

    await testDeps.definitionRepo.bulkPut([
      {
        id: def1Id,
        workspaceId: 'default',
        slug: 'shared-skill',
        displayName: 'Shared (1)',
        description: 'First',
        sourceType: 'local',
        lifecycleStatus: 'ready',
        latestVersionId: null,
        defaultInstanceId: null,
        tags: [],
        archivedAt: null,
        metadata: {},
        createdAt: now,
        updatedAt: now,
      },
      {
        id: def2Id,
        workspaceId: 'default',
        slug: 'shared-skill',
        displayName: 'Shared (2)',
        description: 'Second',
        sourceType: 'local',
        lifecycleStatus: 'ready',
        latestVersionId: null,
        defaultInstanceId: null,
        tags: [],
        archivedAt: null,
        metadata: {},
        createdAt: now,
        updatedAt: now,
      },
    ]);

    // Add version to def1
    const verDeps: SkillVersionServiceDeps = {
      definitionRepo: testDeps.definitionRepo,
      versionRepo: testDeps.versionRepo,
      toolRegistry: mockToolRegistry,
      idGen,
      tsGen,
    };
    const v1 = await createSkillVersion(verDeps, {
      skillDefinitionId: def1Id,
      version: '1.0.0',
      manifest: fullManifest,
      moduleSource: '',
      createdBy: 'user',
    });

    // Add version to def2
    const v2 = await createSkillVersion(verDeps, {
      skillDefinitionId: def2Id,
      version: '2.0.0',
      manifest: fullManifest,
      moduleSource: '',
      createdBy: 'user',
    });

    // Add instance to def2
    const instDeps: SkillInstanceServiceDeps = {
      definitionRepo: testDeps.definitionRepo,
      versionRepo: testDeps.versionRepo,
      instanceRepo: testDeps.instanceRepo,
      secretBindingRepo: testDeps.secretBindingRepo,
      idGen,
      tsGen,
      transactionRunner: testDeps.transactionRunner,
    };
    const inst = await createSkillInstance(instDeps, {
      skillDefinitionId: def2Id,
      selectedVersionId: v2.id,
      instanceKey: 'shared-inst',
      displayName: 'Shared Instance',
    });

    await normalizeDuplicateSkillDefinitions(normDeps, 'default');

    // Both definitions have 1 version each — tie-breaker is updatedAt (both same),
    // so first one (def1Id) should be canonical. But with equal versions and timestamps,
    // the ordering depends on array order. Let's verify the end state:
    const allVersions = await testDeps.versionRepo.getAll();
    // All versions should point to the same canonical definition
    const defIds = new Set(allVersions.map((v) => v.skillDefinitionId));
    expect(defIds.size).toBe(1); // All reattached to canonical

    // Instance should be reattached
    const updatedInst = await testDeps.instanceRepo.get(inst.id);
    expect(updatedInst!.skillDefinitionId).toBe([...defIds][0]);
  });
});
