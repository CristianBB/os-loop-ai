import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import 'fake-indexeddb/auto';
import { createSkillDefinition, type SkillDefinitionServiceDeps } from '@/lib/skills/skill-definition-service';
import { createSkillVersion, publishSkillVersion, type SkillVersionServiceDeps } from '@/lib/skills/skill-version-service';
import { DuplicateSkillVersionError, InvalidSemverError, InvalidSkillVersionStatusError } from '@/lib/skills/skill-errors';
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

describe.each(['dexie', 'in-memory'] as const)('skill-version-service [%s]', (backend) => {
  let testDeps: TestDeps;
  let defDeps: SkillDefinitionServiceDeps;
  let verDeps: SkillVersionServiceDeps;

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
  });

  afterEach(async () => {
    await testDeps.cleanup();
  });

  describe('createSkillVersion', () => {
    it('creates a new version under existing definition', async () => {
      const { definition } = await createSkillDefinition(defDeps, {
        slug: 'my-skill',
        displayName: 'My Skill',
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

      expect(ver.skillDefinitionId).toBe(definition.id);
      expect(ver.version).toBe('1.0.0');
      expect(ver.status).toBe('draft');
    });

    it('does NOT create a new definition', async () => {
      const { definition } = await createSkillDefinition(defDeps, {
        slug: 'versioned',
        displayName: 'Versioned',
        description: 'Test',
        sourceType: 'local',
      });

      await createSkillVersion(verDeps, {
        skillDefinitionId: definition.id,
        version: '1.0.0',
        manifest: fullManifest,
        moduleSource: '',
        createdBy: 'user',
      });

      await createSkillVersion(verDeps, {
        skillDefinitionId: definition.id,
        version: '2.0.0',
        manifest: fullManifest,
        moduleSource: '',
        createdBy: 'agent',
      });

      const allDefs = await defDeps.definitionRepo.getAll();
      expect(allDefs).toHaveLength(1);

      const versions = await verDeps.versionRepo.getByDefinitionId(definition.id);
      expect(versions).toHaveLength(2);
    });

    it('rejects duplicate version string', async () => {
      const { definition } = await createSkillDefinition(defDeps, {
        slug: 'dup-ver',
        displayName: 'Dup',
        description: 'Test',
        sourceType: 'local',
      });

      await createSkillVersion(verDeps, {
        skillDefinitionId: definition.id,
        version: '1.0.0',
        manifest: fullManifest,
        moduleSource: '',
        createdBy: 'user',
      });

      await expect(
        createSkillVersion(verDeps, {
          skillDefinitionId: definition.id,
          version: '1.0.0',
          manifest: fullManifest,
          moduleSource: '',
          createdBy: 'user',
        }),
      ).rejects.toThrow(DuplicateSkillVersionError);
    });

    it('rejects invalid semver', async () => {
      const { definition } = await createSkillDefinition(defDeps, {
        slug: 'bad-ver',
        displayName: 'Bad',
        description: 'Test',
        sourceType: 'local',
      });

      await expect(
        createSkillVersion(verDeps, {
          skillDefinitionId: definition.id,
          version: 'not-semver',
          manifest: fullManifest,
          moduleSource: '',
          createdBy: 'user',
        }),
      ).rejects.toThrow(InvalidSemverError);
    });
  });

  describe('publishSkillVersion', () => {
    it('transitions draft → ready and updates definition latestVersionId', async () => {
      const { definition } = await createSkillDefinition(defDeps, {
        slug: 'publish-test',
        displayName: 'Publish',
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

      const published = await publishSkillVersion(verDeps, ver.id);
      expect(published.status).toBe('ready');

      const updatedDef = await defDeps.definitionRepo.get(definition.id);
      expect(updatedDef!.latestVersionId).toBe(ver.id);
      expect(updatedDef!.lifecycleStatus).toBe('ready');
    });

    it('rejects publishing a version that is already ready', async () => {
      const { definition } = await createSkillDefinition(defDeps, {
        slug: 'double-pub',
        displayName: 'Double',
        description: 'Test',
        sourceType: 'local',
      });

      const ver = await createSkillVersion(verDeps, {
        skillDefinitionId: definition.id,
        version: '1.0.0',
        manifest: fullManifest,
        moduleSource: '',
        createdBy: 'user',
      });

      await publishSkillVersion(verDeps, ver.id);
      await expect(publishSkillVersion(verDeps, ver.id)).rejects.toThrow(InvalidSkillVersionStatusError);
    });
  });
});
