import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import 'fake-indexeddb/auto';
import {
  createSkillDefinition,
  listSkillDefinitions,
  archiveSkillDefinition,
  type SkillDefinitionServiceDeps,
} from '@/lib/skills/skill-definition-service';
import type { SkillManifest } from '@/types';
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

describe.each(['dexie', 'in-memory'] as const)('skill-definition-service [%s]', (backend) => {
  let testDeps: TestDeps;
  let deps: SkillDefinitionServiceDeps;

  beforeEach(() => {
    testDeps = createTestDeps(backend);
    deps = {
      definitionRepo: testDeps.definitionRepo,
      versionRepo: testDeps.versionRepo,
      instanceRepo: testDeps.instanceRepo,
      idGen: testDeps.idGen,
      tsGen: testDeps.tsGen,
      transactionRunner: testDeps.transactionRunner,
    };
  });

  afterEach(async () => {
    await testDeps.cleanup();
  });

  describe('createSkillDefinition', () => {
    it('creates a definition with no initial version', async () => {
      const result = await createSkillDefinition(deps, {
        slug: 'email-manager',
        displayName: 'Email Manager',
        description: 'Manages email',
        sourceType: 'generated',
      });

      expect(result.definition.slug).toBe('email-manager');
      expect(result.definition.lifecycleStatus).toBe('draft');
      expect(result.version).toBeUndefined();
      expect(result.instance).toBeUndefined();
    });

    it('creates definition + initial version + default instance', async () => {
      const result = await createSkillDefinition(deps, {
        slug: 'summarizer',
        displayName: 'Summarizer',
        description: 'Summarizes text',
        sourceType: 'local',
        initialVersion: {
          version: '0.1.0',
          manifest: fullManifest,
          moduleSource: 'export async function execute() { return {}; }',
          createdBy: 'user',
        },
        createDefaultInstance: true,
      });

      expect(result.definition.slug).toBe('summarizer');
      expect(result.version).toBeDefined();
      expect(result.version!.version).toBe('0.1.0');
      expect(result.version!.skillDefinitionId).toBe(result.definition.id);
      expect(result.instance).toBeDefined();
      expect(result.instance!.isDefault).toBe(true);
      expect(result.instance!.instanceKey).toBe('summarizer');
      expect(result.definition.latestVersionId).toBe(result.version!.id);
      expect(result.definition.defaultInstanceId).toBe(result.instance!.id);
    });

    it('fails if slug already exists in workspace', async () => {
      await createSkillDefinition(deps, {
        slug: 'unique-skill',
        displayName: 'Unique',
        description: 'First',
        sourceType: 'local',
      });

      await expect(
        createSkillDefinition(deps, {
          slug: 'unique-skill',
          displayName: 'Duplicate',
          description: 'Second',
          sourceType: 'local',
        }),
      ).rejects.toThrow('already exists');
    });
  });

  describe('listSkillDefinitions', () => {
    it('returns one row per logical skill family', async () => {
      await createSkillDefinition(deps, {
        slug: 'skill-a',
        displayName: 'A',
        description: 'A',
        sourceType: 'local',
      });
      await createSkillDefinition(deps, {
        slug: 'skill-b',
        displayName: 'B',
        description: 'B',
        sourceType: 'generated',
      });

      const all = await listSkillDefinitions(deps);
      expect(all).toHaveLength(2);
    });

    it('filters by workspaceId', async () => {
      await createSkillDefinition(deps, {
        slug: 'ws1-skill',
        displayName: 'WS1',
        description: 'In ws-1',
        sourceType: 'local',
        workspaceId: 'ws-1',
      });
      await createSkillDefinition(deps, {
        slug: 'ws2-skill',
        displayName: 'WS2',
        description: 'In ws-2',
        sourceType: 'local',
        workspaceId: 'ws-2',
      });

      const ws1Only = await listSkillDefinitions(deps, { workspaceId: 'ws-1' });
      expect(ws1Only).toHaveLength(1);
      expect(ws1Only[0].slug).toBe('ws1-skill');
    });

    it('filters by sourceType', async () => {
      await createSkillDefinition(deps, {
        slug: 'local-skill',
        displayName: 'Local',
        description: 'Local',
        sourceType: 'local',
      });
      await createSkillDefinition(deps, {
        slug: 'gen-skill',
        displayName: 'Gen',
        description: 'Gen',
        sourceType: 'generated',
      });

      const local = await listSkillDefinitions(deps, { sourceType: 'local' });
      expect(local).toHaveLength(1);
      expect(local[0].slug).toBe('local-skill');
    });
  });

  describe('archiveSkillDefinition', () => {
    it('sets lifecycleStatus to archived', async () => {
      const { definition } = await createSkillDefinition(deps, {
        slug: 'to-archive',
        displayName: 'Archive Me',
        description: 'Will be archived',
        sourceType: 'local',
      });

      const archived = await archiveSkillDefinition(deps, definition.id);
      expect(archived.lifecycleStatus).toBe('archived');
      expect(archived.archivedAt).toBeDefined();
    });
  });
});
