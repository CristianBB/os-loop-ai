import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieSkillVersionRepository } from '@/lib/db/repositories/skill-version.repository';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillManifest } from '@/types/skill-manifest';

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

function makeVer(overrides: Partial<SkillVersion> & { id: ReturnType<typeof makeId> }): SkillVersion {
  return {
    workspaceId: 'default',
    skillDefinitionId: makeId(100),
    version: '1.0.0',
    status: 'ready',
    manifest: fullManifest,
    moduleSource: 'export async function execute() { return {}; }',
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
    createdBy: 'user',
    metadata: {},
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

describe('DexieSkillVersionRepository', () => {
  let db: AppDatabase;
  let repo: DexieSkillVersionRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieSkillVersionRepository(db.skillVersions);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('puts and gets a version', async () => {
    const ver = makeVer({ id: makeId(1) });
    await repo.put(ver);
    const result = await repo.get(ver.id);
    expect(result).toBeDefined();
    expect(result!.version).toBe('1.0.0');
  });

  it('getByDefinitionId returns matching versions', async () => {
    const defId = makeId(100);
    await repo.bulkPut([
      makeVer({ id: makeId(1), skillDefinitionId: defId, version: '1.0.0' }),
      makeVer({ id: makeId(2), skillDefinitionId: defId, version: '2.0.0' }),
      makeVer({ id: makeId(3), skillDefinitionId: makeId(200), version: '1.0.0' }),
    ]);
    const results = await repo.getByDefinitionId(defId);
    expect(results).toHaveLength(2);
  });

  it('getLatestByDefinitionId returns highest semver version', async () => {
    const defId = makeId(100);
    await repo.bulkPut([
      makeVer({ id: makeId(1), skillDefinitionId: defId, version: '1.0.0' }),
      makeVer({ id: makeId(2), skillDefinitionId: defId, version: '2.0.0' }),
      makeVer({ id: makeId(3), skillDefinitionId: defId, version: '1.5.0' }),
    ]);
    const result = await repo.getLatestByDefinitionId(defId);
    expect(result).toBeDefined();
    expect(result!.version).toBe('2.0.0');
  });

  it('getByStatus filters correctly', async () => {
    await repo.bulkPut([
      makeVer({ id: makeId(1), status: 'ready' }),
      makeVer({ id: makeId(2), status: 'draft' }),
    ]);
    const results = await repo.getByStatus('draft');
    expect(results).toHaveLength(1);
    expect(results[0].status).toBe('draft');
  });

  it('getByVersion returns the matching version', async () => {
    const defId = makeId(100);
    await repo.bulkPut([
      makeVer({ id: makeId(1), skillDefinitionId: defId, version: '1.0.0' }),
      makeVer({ id: makeId(2), skillDefinitionId: defId, version: '2.0.0' }),
    ]);
    const result = await repo.getByVersion('default', defId, '1.0.0');
    expect(result).toBeDefined();
    expect(result!.id).toBe(makeId(1));
    expect(result!.version).toBe('1.0.0');
  });

  it('getByVersion returns undefined when version does not exist', async () => {
    const result = await repo.getByVersion('default', makeId(100), '9.9.9');
    expect(result).toBeUndefined();
  });

  it('getByVersion scopes lookup to workspaceId', async () => {
    const defId = makeId(100);
    await repo.put(makeVer({ id: makeId(1), skillDefinitionId: defId, version: '1.0.0', workspaceId: 'ws-a' }));
    const result = await repo.getByVersion('ws-b', defId, '1.0.0');
    expect(result).toBeUndefined();
  });

  it('listBySkillDefinition returns versions scoped to workspaceId and skillDefinitionId', async () => {
    const defId = makeId(100);
    await repo.bulkPut([
      makeVer({ id: makeId(1), skillDefinitionId: defId, version: '1.0.0', workspaceId: 'ws-1' }),
      makeVer({ id: makeId(2), skillDefinitionId: defId, version: '2.0.0', workspaceId: 'ws-1' }),
      makeVer({ id: makeId(3), skillDefinitionId: defId, version: '1.0.0', workspaceId: 'ws-2' }),
      makeVer({ id: makeId(4), skillDefinitionId: makeId(200), version: '1.0.0', workspaceId: 'ws-1' }),
    ]);
    const results = await repo.listBySkillDefinition('ws-1', defId);
    expect(results).toHaveLength(2);
    expect(results.every((v) => v.workspaceId === 'ws-1' && v.skillDefinitionId === defId)).toBe(true);
  });

  it('listBySkillDefinition returns empty array when none match', async () => {
    const results = await repo.listBySkillDefinition('default', makeId(999));
    expect(results).toHaveLength(0);
  });

  it('updateStatus changes status and updates updatedAt', async () => {
    const ver = makeVer({ id: makeId(1), status: 'draft' });
    await repo.put(ver);
    await repo.updateStatus('default', ver.id, 'ready');
    const result = await repo.get(ver.id);
    expect(result).toBeDefined();
    expect(result!.status).toBe('ready');
    expect(result!.updatedAt).not.toBe(ts);
  });

  it('updateStatus does nothing when id belongs to a different workspace', async () => {
    const ver = makeVer({ id: makeId(1), status: 'draft', workspaceId: 'ws-a' });
    await repo.put(ver);
    await repo.updateStatus('ws-b', ver.id, 'ready');
    const result = await repo.get(ver.id);
    expect(result!.status).toBe('draft');
  });
});
