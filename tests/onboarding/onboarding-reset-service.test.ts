import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AppDatabase, resetDatabase } from '@/lib/db/database';
import { resetEnvironment } from '@/lib/onboarding/onboarding-reset-service';
import { isVaultUnlocked, _resetKeyForTesting } from '@/lib/vault/vault-unlock-service';
import { uniqueDbName } from '../db/db-test-helpers';
import type { IsoDateString, UUIDv7 } from '@/types';

describe('resetEnvironment', () => {
  let db: AppDatabase;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
  });

  afterEach(async () => {
    try {
      db.close();
      await db.delete();
    } catch {
      // already deleted
    }
    resetDatabase();
    _resetKeyForTesting();
  });

  it('clears all tables in the database', async () => {
    // Insert some data into several tables
    const now = '2025-01-15T10:30:00.000Z' as IsoDateString;
    const id = '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7;

    await db.agentDocuments.put({
      id,
      documentType: 'agent_profile',
      name: 'Loop',
      avatarUrl: null,
      bio: 'test',
      displayPreferences: null,
      version: 1,
      createdAt: now,
      updatedAt: now,
    });

    await db.conversationSessions.put({
      id,
      agentId: id,
      title: 'Test',
      titleSource: 'manual',
      status: 'active',
      createdAt: now,
      updatedAt: now,
      lastMessageAt: now,
    });

    expect(await db.agentDocuments.count()).toBe(1);
    expect(await db.conversationSessions.count()).toBe(1);

    await resetEnvironment(db);

    // Re-open the database to check
    const freshDb = new AppDatabase(db.name);
    expect(await freshDb.agentDocuments.count()).toBe(0);
    expect(await freshDb.conversationSessions.count()).toBe(0);
    freshDb.close();
  });

  it('locks the vault after reset', async () => {
    // Simulate unlocked vault
    _resetKeyForTesting();

    await resetEnvironment(db);

    expect(isVaultUnlocked()).toBe(false);
  });

  it('clears all tables by iterating every table', async () => {
    const now = '2025-01-15T10:30:00.000Z' as IsoDateString;
    const id = '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7;
    const id2 = '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7;

    await db.agentDocuments.put({
      id,
      documentType: 'agent_profile',
      name: 'Loop',
      avatarUrl: null,
      bio: 'test',
      displayPreferences: null,
      version: 1,
      createdAt: now,
      updatedAt: now,
    });

    await db.secretRecords.put({
      id,
      name: 'provider_openai_api_key',
      encryptedValue: new ArrayBuffer(8),
      iv: new Uint8Array(12),
      createdAt: now,
      updatedAt: now,
    });

    await db.conversationMessages.put({
      id: id2,
      sessionId: id,
      role: 'user',
      contentBlocks: [{ type: 'text', text: 'hi' }],
      status: 'completed',
      createdAt: now,
      updatedAt: now,
    } as never);

    await db.scheduledTasks.put({
      id,
      name: 'test-task',
      enabled: true,
      cronExpression: '*/5 * * * *',
      action: { type: 'send_message', payload: {} },
      nextRunAt: now,
      createdAt: now,
      updatedAt: now,
    } as never);

    await resetEnvironment(db);

    const freshDb = new AppDatabase(db.name);
    for (const table of freshDb.tables) {
      expect(await table.count(), `table ${table.name} should be empty`).toBe(0);
    }
    freshDb.close();
  });

  it('completes without error on an empty database', async () => {
    await expect(resetEnvironment(db)).resolves.not.toThrow();
  });
});
