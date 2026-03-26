import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, ts2, makeId, isFloat32Array, isArrayBuffer, isUint8Array } from './db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import type {
  AgentProfile,
  ConversationSession,
  ConversationMessage,
  MemoryEntry,
  SecretRecord,
  IsoDateString,
} from '@/types';

describe('Database integration', () => {
  let db: AppDatabase;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  it('initializes with no remote dependency and opens all tables', async () => {
    await db.open();
    expect(db.isOpen()).toBe(true);

    const tableNames = db.tables.map((t) => t.name).sort();
    expect(tableNames).toHaveLength(36);
  });

  it('persists and retrieves records across multiple tables', async () => {
    const profile: AgentProfile = {
      id: makeId(1),
      documentType: 'agent_profile',
      name: 'Loop',
      avatarUrl: null,
      bio: null,
      displayPreferences: null,
      version: 1,
      createdAt: ts,
      updatedAt: ts,
    };

    const session: ConversationSession = {
      id: makeId(2),
      agentId: makeId(100),
      title: 'Chat 1',
      titleSource: 'manual',
      status: 'active',
      createdAt: ts,
      updatedAt: ts,
      lastMessageAt: ts,
    };

    const msg: ConversationMessage = {
      id: makeId(3),
      sessionId: makeId(2),
      role: 'user',
      contentBlocks: [{ type: 'text', text: 'Hello' }],
      status: 'completed',
      toolCalls: null,
      toolResults: null,
      createdAt: ts,
      updatedAt: ts,
      linkedRunId: null,
    };

    await db.agentDocuments.put(profile);
    await db.conversationSessions.put(session);
    await db.conversationMessages.put(msg);

    const savedProfile = await db.agentDocuments.get(makeId(1));
    expect(savedProfile).toBeDefined();
    expect((savedProfile as AgentProfile).name).toBe('Loop');

    const savedSession = await db.conversationSessions.get(makeId(2));
    expect(savedSession!.title).toBe('Chat 1');

    const msgs = await db.conversationMessages.where('sessionId').equals(makeId(2)).toArray();
    expect(msgs).toHaveLength(1);
    expect(msgs[0].contentBlocks[0]).toEqual({ type: 'text', text: 'Hello' });
  });

  it('preserves Float32Array through put/get cycle (blob-safe)', async () => {
    const embedding = new Float32Array(384);
    for (let i = 0; i < 384; i++) embedding[i] = i / 384;

    const entry: MemoryEntry = {
      id: makeId(1),
      agentId: makeId(100),
      title: null,
      category: 'episodic',
      content: 'Test memory',
      embedding,
      confidence: 0.9,
      importance: 0.8,
      sensitivity: 'normal',
      sourceSessionId: null,
      sourceMessageId: null,
      sourceRefs: [],
      tags: ['test'],
      accessCount: 0,
      lastAccessedAt: null,
      createdAt: ts,
      updatedAt: ts,
    };

    await db.memoryEntries.put(entry);
    const result = await db.memoryEntries.get(makeId(1));

    expect(isFloat32Array(result!.embedding)).toBe(true);
    expect(result!.embedding.length).toBe(384);
    expect(result!.embedding[0]).toBeCloseTo(0 / 384);
    expect(result!.embedding[383]).toBeCloseTo(383 / 384);
  });

  it('preserves ArrayBuffer and Uint8Array through put/get cycle (blob-safe)', async () => {
    const data = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]).buffer;
    const iv = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120]);

    const secret: SecretRecord = {
      id: makeId(1),
      name: 'test-secret',
      encryptedValue: data,
      iv,
      createdAt: ts,
      updatedAt: ts,
    };

    await db.secretRecords.put(secret);
    const result = await db.secretRecords.get(makeId(1));

    expect(isArrayBuffer(result!.encryptedValue)).toBe(true);
    expect(new Uint8Array(result!.encryptedValue)).toEqual(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]));
    expect(isUint8Array(result!.iv)).toBe(true);
    expect(result!.iv.length).toBe(12);
  });

  it('referential queries work across tables', async () => {
    const sessionId = makeId(10);

    await db.conversationSessions.put({
      id: sessionId,
      agentId: makeId(100),
      title: 'Test',
      titleSource: null,
      status: 'active',
      createdAt: ts,
      updatedAt: ts,
      lastMessageAt: ts2,
    });

    await db.conversationMessages.bulkPut([
      {
        id: makeId(1),
        sessionId,
        role: 'user',
        contentBlocks: [{ type: 'text', text: 'msg1' }],
        status: 'completed',
        toolCalls: null,
        toolResults: null,
        createdAt: ts,
        updatedAt: ts,
        linkedRunId: null,
      },
      {
        id: makeId(2),
        sessionId,
        role: 'assistant',
        contentBlocks: [{ type: 'text', text: 'msg2' }],
        status: 'completed',
        toolCalls: null,
        toolResults: null,
        createdAt: ts2,
        updatedAt: ts2,
        linkedRunId: null,
      },
    ]);

    await db.checkpointSummaries.put({
      id: makeId(3),
      sessionId,
      turnRangeStart: 0,
      turnRangeEnd: 1,
      summary: 'Summary',
      goals: [],
      unresolvedItems: [],
      learnedPreferences: [],
      referencedTools: [],
      referencedSkills: [],
      extractedMemoryCandidates: [],
      createdAt: ts2,
    });

    const session = await db.conversationSessions.get(sessionId);
    expect(session).toBeDefined();

    const messages = await db.conversationMessages.where('sessionId').equals(sessionId).sortBy('createdAt');
    expect(messages).toHaveLength(2);
    expect(messages[0].contentBlocks[0]).toEqual({ type: 'text', text: 'msg1' });
    expect(messages[1].contentBlocks[0]).toEqual({ type: 'text', text: 'msg2' });

    const checkpoints = await db.checkpointSummaries.where('sessionId').equals(sessionId).toArray();
    expect(checkpoints).toHaveLength(1);
    expect(checkpoints[0].summary).toBe('Summary');
  });

  it('version upgrade preserves existing records', async () => {
    // In v1 there's no upgrade to test, but verify the infrastructure works:
    // insert data, close, reopen, data is still there
    await db.agentDocuments.put({
      id: makeId(1),
      documentType: 'agent_profile',
      name: 'Loop',
      avatarUrl: null,
      bio: null,
      displayPreferences: null,
      version: 1,
      createdAt: ts,
      updatedAt: ts,
    } as AgentProfile);

    db.close();

    // Reopen same database
    const db2 = new AppDatabase(db.name);
    const result = await db2.agentDocuments.get(makeId(1));
    expect(result).toBeDefined();
    expect((result as AgentProfile).name).toBe('Loop');

    db2.close();
    await db2.delete();
  });
});
