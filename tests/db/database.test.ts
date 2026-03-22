import { describe, it, expect, afterEach } from 'vitest';
import { uniqueDbName } from './db-test-helpers';
import { AppDatabase, getDatabase, resetDatabase } from '@/lib/db/database';
import Dexie from 'dexie';

describe('AppDatabase', () => {
  const databases: AppDatabase[] = [];

  function createDb(): AppDatabase {
    const db = new AppDatabase(uniqueDbName());
    databases.push(db);
    return db;
  }

  afterEach(async () => {
    for (const db of databases) {
      db.close();
      await db.delete();
    }
    databases.length = 0;
    resetDatabase();
  });

  it('extends Dexie', () => {
    const db = createDb();
    expect(db).toBeInstanceOf(Dexie);
  });

  it('opens successfully', async () => {
    const db = createDb();
    await db.open();
    expect(db.isOpen()).toBe(true);
  });

  it('has all 20 typed table properties', () => {
    const db = createDb();
    const expectedTables = [
      'agentDocuments',
      'conversationSessions',
      'conversationMessages',
      'checkpointSummaries',
      'memoryEntries',
      'agentRuns',
      'agentRunSteps',
      'runtimeEventLogs',
      'skillPackages',
      'skillDrafts',
      'installedSkillRecords',
      'marketplaceCachedMeta',
      'secretRecords',
      'credentialBindings',
      'approvalRequests',
      'approvalDecisions',
      'scheduledTasks',
      'scheduledRuns',
      'syncOperations',
      'deviceRecords',
    ];

    for (const table of expectedTables) {
      expect(db[table as keyof AppDatabase], `table ${table} should exist`).toBeDefined();
    }
  });

  it('can close and delete', async () => {
    const db = createDb();
    await db.open();
    db.close();
    expect(db.isOpen()).toBe(false);
    await db.delete();
  });

  it('does not require any remote service to initialize', async () => {
    const db = createDb();
    await db.open();
    expect(db.isOpen()).toBe(true);
  });

  it('getDatabase returns a singleton', () => {
    const a = getDatabase();
    const b = getDatabase();
    databases.push(a);
    expect(a).toBe(b);
  });

  it('getDatabase accepts a custom name', () => {
    const name = uniqueDbName();
    const db = getDatabase(name);
    databases.push(db);
    expect(db.name).toBe(name);
  });
});
