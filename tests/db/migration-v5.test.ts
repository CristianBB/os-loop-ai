import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { uniqueDbName, ts, ts2, makeId } from './db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import { SCHEMA_VERSIONS } from '@/lib/db/schema';
import { MIGRATIONS } from '@/lib/db/migrations';
import type { SkillPackage, IsoDateString, UUIDv7 } from '@/types';
import type { SkillDefinition } from '@/types/skill-definition';
import type { SkillVersion } from '@/types/skill-version';
import type { SkillInstance } from '@/types/skill-instance';
import type { SecretBinding } from '@/types/secret-binding';

function makePkg(overrides: Partial<SkillPackage> & { id: UUIDv7; name: string }): SkillPackage {
  return {
    description: 'A test skill',
    version: '1.0.0',
    sourceType: 'local',
    lifecycleState: 'ready',
    sourceRepositoryUrl: null,
    author: 'user',
    authorship: { origin: 'user' },
    manifest: {
      schemaVersion: '2.0' as const,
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
    installedAt: null,
    forkedFrom: null,
    createdAt: ts,
    updatedAt: ts,
    ...overrides,
  };
}

/**
 * Creates a v4 database, populates it with data, closes it,
 * then re-opens as AppDatabase (v5) to trigger the migration.
 */
async function createV4DatabaseWithData(
  dbName: string,
  populateFn: (db: Dexie) => Promise<void>,
): Promise<AppDatabase> {
  // Create a v4-only database
  const v4Db = new Dexie(dbName);
  v4Db.version(1).stores(SCHEMA_VERSIONS[1]);
  v4Db.version(2).stores(SCHEMA_VERSIONS[2]);
  v4Db.version(3).stores(SCHEMA_VERSIONS[3]).upgrade(MIGRATIONS[3]);
  v4Db.version(4).stores(SCHEMA_VERSIONS[4]);

  await v4Db.open();
  await populateFn(v4Db);
  v4Db.close();

  // Re-open with AppDatabase which includes v5
  const appDb = new AppDatabase(dbName);
  await appDb.open();
  return appDb;
}

describe('Migration v5: SkillPackage → Definition/Version/Instance', () => {
  const dbNames: string[] = [];
  const openDbs: Dexie[] = [];

  afterEach(async () => {
    for (const db of openDbs) {
      db.close();
      await db.delete();
    }
    openDbs.length = 0;
  });

  async function migrate(populateFn: (db: Dexie) => Promise<void>): Promise<AppDatabase> {
    const name = uniqueDbName();
    dbNames.push(name);
    const db = await createV4DatabaseWithData(name, populateFn);
    openDbs.push(db);
    return db;
  }

  it('migrates a single package into 1 definition + 1 version + 1 instance', async () => {
    const db = await migrate(async (v4) => {
      await v4.table('skillPackages').put(makePkg({ id: makeId(1), name: 'summarizer' }));
    });

    const defs = await db.skillDefinitions.toArray();
    expect(defs).toHaveLength(1);
    expect(defs[0].slug).toBe('summarizer');
    expect(defs[0].displayName).toBe('summarizer');
    expect(defs[0].sourceType).toBe('local');
    expect(defs[0].lifecycleStatus).toBe('ready');
    expect(defs[0].workspaceId).toBe('default');

    const versions = await db.skillVersions.toArray();
    expect(versions).toHaveLength(1);
    expect(versions[0].skillDefinitionId).toBe(defs[0].id);
    expect(versions[0].version).toBe('1.0.0');
    expect(versions[0].status).toBe('ready');
    expect(versions[0].manifest.schemaVersion).toBe('2.0');

    const instances = await db.skillInstances.toArray();
    expect(instances).toHaveLength(1);
    expect(instances[0].skillDefinitionId).toBe(defs[0].id);
    expect(instances[0].selectedVersionId).toBe(versions[0].id);
    expect(instances[0].instanceKey).toBe('summarizer');
    expect(instances[0].status).toBe('ready');
    expect(instances[0].isDefault).toBe(true);

    // Cross-references
    expect(defs[0].latestVersionId).toBe(versions[0].id);
    expect(defs[0].defaultInstanceId).toBe(instances[0].id);
  });

  it('migrates duplicate same-name packages into 1 definition with merged versions and multiple instances', async () => {
    const db = await migrate(async (v4) => {
      await v4.table('skillPackages').bulkPut([
        makePkg({ id: makeId(1), name: 'email-manager', version: '1.0.0', updatedAt: ts }),
        makePkg({ id: makeId(2), name: 'email-manager', version: '2.0.0', updatedAt: ts2 }),
      ]);
    });

    const defs = await db.skillDefinitions.toArray();
    expect(defs).toHaveLength(1);
    expect(defs[0].slug).toBe('email-manager');

    const versions = await db.skillVersions.toArray();
    expect(versions).toHaveLength(2);
    const versionStrings = versions.map((v) => v.version).sort();
    expect(versionStrings).toEqual(['1.0.0', '2.0.0']);

    const instances = await db.skillInstances.toArray();
    expect(instances).toHaveLength(2);

    // Canonical (v2.0.0, higher semver) should be default
    const defaultInst = instances.find((i) => i.isDefault);
    expect(defaultInst).toBeDefined();
    const nonDefaultInst = instances.find((i) => !i.isDefault);
    expect(nonDefaultInst).toBeDefined();
    expect(nonDefaultInst!.instanceKey).toMatch(/email-manager-\d+/);
  });

  it('maps lifecycle states correctly for versions', async () => {
    const db = await migrate(async (v4) => {
      await v4.table('skillPackages').bulkPut([
        makePkg({ id: makeId(1), name: 'draft-skill', lifecycleState: 'draft' }),
        makePkg({ id: makeId(2), name: 'ready-skill', lifecycleState: 'ready' }),
        makePkg({ id: makeId(3), name: 'disabled-skill', lifecycleState: 'disabled' }),
        makePkg({ id: makeId(4), name: 'installed-skill', lifecycleState: 'installed' }),
        makePkg({ id: makeId(5), name: 'failed-skill', lifecycleState: 'validation_failed' }),
      ]);
    });

    const versions = await db.skillVersions.toArray();
    const defs = await db.skillDefinitions.toArray();
    const versionMap = new Map<string, string>();
    for (const v of versions) {
      const def = defs.find((d) => d.id === v.skillDefinitionId);
      if (def) versionMap.set(def.slug, v.status);
    }

    expect(versionMap.get('draft-skill')).toBe('draft');
    expect(versionMap.get('ready-skill')).toBe('ready');
    expect(versionMap.get('disabled-skill')).toBe('ready');
    expect(versionMap.get('installed-skill')).toBe('ready');
    expect(versionMap.get('failed-skill')).toBe('failed');
  });

  it('maps lifecycle states correctly for instances', async () => {
    const db = await migrate(async (v4) => {
      await v4.table('skillPackages').bulkPut([
        makePkg({ id: makeId(1), name: 'ready-skill', lifecycleState: 'ready' }),
        makePkg({ id: makeId(2), name: 'disabled-skill', lifecycleState: 'disabled' }),
        makePkg({ id: makeId(3), name: 'draft-skill', lifecycleState: 'draft' }),
        makePkg({ id: makeId(4), name: 'incompat-skill', lifecycleState: 'incompatible' }),
      ]);
    });

    const instances = await db.skillInstances.toArray();
    const defs = await db.skillDefinitions.toArray();
    const instanceStatusMap = new Map<string, string>();
    for (const i of instances) {
      const def = defs.find((d) => d.id === i.skillDefinitionId);
      if (def) instanceStatusMap.set(def.slug, i.status);
    }

    expect(instanceStatusMap.get('ready-skill')).toBe('ready');
    expect(instanceStatusMap.get('disabled-skill')).toBe('disabled');
    expect(instanceStatusMap.get('draft-skill')).toBe('configuring');
    expect(instanceStatusMap.get('incompat-skill')).toBe('needs_reconfiguration');
  });

  it('extracts secret requirements from manifest.requiredBindings', async () => {
    const db = await migrate(async (v4) => {
      await v4.table('skillPackages').put(makePkg({
        id: makeId(1),
        name: 'oauth-skill',
        manifest: {
          schemaVersion: '2.0',
          capabilities: ['auth'],
          requiredBindings: [
            { name: 'API Token', scope: 'api-token', description: 'Main API token', required: true },
            { name: 'Webhook Secret', scope: 'webhook-secret', description: 'Webhook signing secret', required: false },
          ],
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
        },
      }));
    });

    const versions = await db.skillVersions.toArray();
    expect(versions).toHaveLength(1);
    expect(versions[0].secretRequirements).toHaveLength(2);
    expect(versions[0].secretRequirements[0].key).toBe('api-token');
    expect(versions[0].secretRequirements[0].label).toBe('API Token');
    expect(versions[0].secretRequirements[0].required).toBe(true);
    expect(versions[0].secretRequirements[1].key).toBe('webhook-secret');
    expect(versions[0].secretRequirements[1].required).toBe(false);
  });

  it('remaps credential bindings from old skillPackage id to new instance id', async () => {
    const db = await migrate(async (v4) => {
      await v4.table('skillPackages').put(makePkg({ id: makeId(1), name: 'bound-skill' }));
      await v4.table('credentialBindings').put({
        id: makeId(100),
        secretId: makeId(200),
        targetType: 'skill',
        targetId: makeId(1),
        scope: 'api-token',
        allowedDomains: [],
        allowedTools: [],
        createdAt: ts,
        revokedAt: null,
      });
    });

    const instances = await db.skillInstances.toArray();
    expect(instances).toHaveLength(1);

    const bindings = await db.credentialBindings.toArray();
    const skillBindings = bindings.filter((b) => b.targetType === 'skill');
    expect(skillBindings).toHaveLength(1);
    expect(skillBindings[0].targetId).toBe(instances[0].id);
  });

  it('remaps oauth tokens from old skillPackage id to new instance id', async () => {
    const db = await migrate(async (v4) => {
      await v4.table('skillPackages').put(makePkg({ id: makeId(1), name: 'oauth-skill' }));
      await v4.table('oauthTokens').put({
        id: 'oauth-1',
        skillId: makeId(1),
        providerId: 'google',
        encryptedPayload: new ArrayBuffer(0),
        iv: new Uint8Array(0),
        createdAt: ts,
        updatedAt: ts,
      });
    });

    const instances = await db.skillInstances.toArray();
    expect(instances).toHaveLength(1);

    const tokens = await db.oauthTokens.toArray();
    expect(tokens).toHaveLength(1);
    expect(tokens[0].skillId).toBe(instances[0].id);
  });

  it('remaps installedSkillRecords from old skillPackage id to new instance id', async () => {
    const db = await migrate(async (v4) => {
      await v4.table('skillPackages').put(makePkg({
        id: makeId(1),
        name: 'marketplace-skill',
        sourceType: 'marketplace',
        lifecycleState: 'installed',
        installedAt: ts,
      }));
      await v4.table('installedSkillRecords').put({
        skillId: makeId(1),
        sourceRepositoryId: 'repo-1',
        sourceRepositoryUrl: 'https://example.com/repo',
        skillSlug: 'marketplace-skill',
        installedVersion: '1.0.0',
        latestVersion: null,
        installedAt: ts,
        lastCheckedAt: ts,
      });
    });

    const instances = await db.skillInstances.toArray();
    expect(instances).toHaveLength(1);

    const records = await db.installedSkillRecords.toArray();
    expect(records).toHaveLength(1);
    expect(records[0].skillId).toBe(instances[0].id);
  });

  it('preserves config values in the migrated instance', async () => {
    const db = await migrate(async (v4) => {
      await v4.table('skillPackages').put(makePkg({
        id: makeId(1),
        name: 'configured-skill',
        config: { apiUrl: 'https://api.example.com', maxRetries: 3 },
        lifecycleState: 'configured',
      }));
    });

    const instances = await db.skillInstances.toArray();
    expect(instances).toHaveLength(1);
    expect(instances[0].configValues).toEqual({ apiUrl: 'https://api.example.com', maxRetries: 3 });
  });

  it('creates secretBinding rows from remapped credential bindings', async () => {
    const db = await migrate(async (v4) => {
      await v4.table('skillPackages').put(makePkg({
        id: makeId(1),
        name: 'bound-skill',
        manifest: {
          schemaVersion: '2.0',
          capabilities: [],
          requiredBindings: [
            { name: 'API Token', scope: 'api-token', description: 'Token', required: true },
          ],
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
        },
      }));
      await v4.table('credentialBindings').put({
        id: makeId(100),
        secretId: makeId(200),
        targetType: 'skill',
        targetId: makeId(1),
        scope: 'api-token',
        allowedDomains: [],
        allowedTools: [],
        createdAt: ts,
        revokedAt: null,
      });
    });

    const secretBindings = await db.secretBindings.toArray();
    expect(secretBindings).toHaveLength(1);
    expect(secretBindings[0].requirementKey).toBe('api-token');
    expect(secretBindings[0].status).toBe('active');

    const instances = await db.skillInstances.toArray();
    expect(secretBindings[0].skillInstanceId).toBe(instances[0].id);
  });

  it('handles packages with no requiredBindings gracefully', async () => {
    const db = await migrate(async (v4) => {
      await v4.table('skillPackages').put(makePkg({ id: makeId(1), name: 'simple-skill' }));
    });

    const versions = await db.skillVersions.toArray();
    expect(versions[0].secretRequirements).toEqual([]);
    const secretBindings = await db.secretBindings.toArray();
    expect(secretBindings).toHaveLength(0);
  });

  it('records migration audit note in definition metadata', async () => {
    const db = await migrate(async (v4) => {
      await v4.table('skillPackages').put(makePkg({ id: makeId(1), name: 'audited-skill' }));
    });

    const defs = await db.skillDefinitions.toArray();
    expect(defs[0].metadata).toHaveProperty('migrationNote');
    expect(defs[0].metadata.migrationNote).toContain('v5');
  });

  it('sets capabilitySummary from manifest.capabilities', async () => {
    const db = await migrate(async (v4) => {
      await v4.table('skillPackages').put(makePkg({
        id: makeId(1),
        name: 'capable-skill',
        manifest: {
          schemaVersion: '2.0',
          capabilities: ['summarize', 'translate', 'classify'],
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
        },
      }));
    });

    const versions = await db.skillVersions.toArray();
    expect(versions[0].capabilitySummary).toEqual(['summarize', 'translate', 'classify']);
  });
});
