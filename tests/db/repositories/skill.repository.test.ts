import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { DexieSkillPackageRepository } from '@/lib/db/repositories/skill.repository';
import type { SkillPackage } from '@/types';

describe('DexieSkillPackageRepository', () => {
  let db: AppDatabase;
  let repo: DexieSkillPackageRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieSkillPackageRepository(db.skillPackages);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const pkg: SkillPackage = {
    id: makeId(1),
    name: 'summarizer',
    description: 'Summarize text',
    version: '1.0.0',
    sourceType: 'local',
    lifecycleState: 'installed',
    sourceRepositoryUrl: null,
    author: 'user',
    authorship: { origin: 'user' },
    manifest: {
      schemaVersion: '2.0' as const,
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
      sandbox: { isolation: 'standard' as const, maxExecutionMs: 30000, maxMemoryMB: 64, allowedGlobals: [], networkRules: [] },
    },
    moduleSource: 'export async function execute(args, host) { return { result: "ok" }; }',
    compiledModule: null,
    uiModuleSource: null,
    config: null,
    configSchema: null,
    runtimeDependencies: [],
    requiredTools: [],
    docs: null,
    trustMetadata: null,
    installedAt: ts,
    forkedFrom: null,
    createdAt: ts,
    updatedAt: ts,
  };

  it('puts and gets a skill package', async () => {
    await repo.put(pkg);
    const result = await repo.get(pkg.id);
    expect(result).toBeDefined();
    expect(result!.name).toBe('summarizer');
  });

  it('getByLifecycleState filters correctly', async () => {
    const draft: SkillPackage = { ...pkg, id: makeId(2), lifecycleState: 'draft' };
    await repo.bulkPut([pkg, draft]);
    const results = await repo.getByLifecycleState('installed');
    expect(results).toHaveLength(1);
  });

  it('getBySourceType filters correctly', async () => {
    const mp: SkillPackage = { ...pkg, id: makeId(2), sourceType: 'marketplace' };
    await repo.bulkPut([pkg, mp]);
    const results = await repo.getBySourceType('local');
    expect(results).toHaveLength(1);
  });
});

describe('DexieSkillPackageRepository (draft lifecycle)', () => {
  let db: AppDatabase;
  let repo: DexieSkillPackageRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieSkillPackageRepository(db.skillPackages);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const draft: SkillPackage = {
    id: makeId(1),
    name: 'new-skill',
    description: 'A draft',
    version: '0.1.0',
    sourceType: 'local',
    lifecycleState: 'draft',
    sourceRepositoryUrl: null,
    author: 'user',
    authorship: { origin: 'user' },
    moduleSource: 'export async function execute(args, host) { return { result: "ok" }; }',
    manifest: { capabilities: ['test'] },
    compiledModule: null,
    uiModuleSource: null,
    config: null,
    configSchema: null,
    runtimeDependencies: [],
    requiredTools: [],
    docs: null,
    trustMetadata: null,
    installedAt: null,
    forkedFrom: null,
    createdAt: ts,
    updatedAt: ts,
  };

  it('puts and gets a draft', async () => {
    await repo.put(draft);
    const result = await repo.get(draft.id);
    expect(result).toBeDefined();
    expect(result!.name).toBe('new-skill');
  });

  it('count works', async () => {
    await repo.put(draft);
    expect(await repo.count()).toBe(1);
  });
});
