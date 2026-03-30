import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, ts2, makeId } from '../db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieConversationSessionRepository,
  DexieConversationMessageRepository,
  DexieCheckpointSummaryRepository,
} from '@/lib/db/repositories/conversation.repository';
import type { ConversationSession, ConversationMessage, ConversationCheckpointSummary } from '@/types';

describe('DexieConversationSessionRepository', () => {
  let db: AppDatabase;
  let repo: DexieConversationSessionRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieConversationSessionRepository(db.conversationSessions);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const session: ConversationSession = {
    id: makeId(1),
    agentId: makeId(100),
    title: 'Test Chat',
    titleSource: 'manual',
    status: 'active',
    createdAt: ts,
    updatedAt: ts,
    lastMessageAt: null,
  };

  it('puts and gets a session', async () => {
    await repo.put(session);
    const result = await repo.get(session.id);
    expect(result).toBeDefined();
    expect(result!.title).toBe('Test Chat');
  });

  it('getByStatus returns matching sessions', async () => {
    const archived: ConversationSession = { ...session, id: makeId(2), status: 'archived' };
    await repo.bulkPut([session, archived]);
    const active = await repo.getByStatus('active');
    expect(active).toHaveLength(1);
    expect(active[0].id).toBe(session.id);
  });

  it('listByLastMessageAt returns sessions sorted newest-first', async () => {
    const session2: ConversationSession = {
      ...session,
      id: makeId(2),
      lastMessageAt: ts2,
    };
    await repo.bulkPut([session, session2]);
    const results = await repo.listByLastMessageAt();
    expect(results).toHaveLength(2);
    expect(results[0].id).toBe(session2.id);
  });

  it('listByLastMessageAt filters by status', async () => {
    const archived: ConversationSession = { ...session, id: makeId(2), status: 'archived', lastMessageAt: ts2 };
    await repo.bulkPut([session, archived]);
    const results = await repo.listByLastMessageAt('active');
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe(session.id);
  });
});

describe('DexieConversationMessageRepository', () => {
  let db: AppDatabase;
  let repo: DexieConversationMessageRepository;

  const sessionId = makeId(10);

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieConversationMessageRepository(db.conversationMessages);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const msg1: ConversationMessage = {
    id: makeId(1),
    sessionId,
    role: 'user',
    contentBlocks: [{ type: 'text', text: 'Hello' }],
    status: 'completed',
    toolCalls: null,
    toolResults: null,
    createdAt: ts,
    updatedAt: ts,
    linkedRunId: null,
  };

  const msg2: ConversationMessage = {
    id: makeId(2),
    sessionId,
    role: 'assistant',
    contentBlocks: [{ type: 'text', text: 'Hi there' }],
    status: 'completed',
    toolCalls: null,
    toolResults: null,
    createdAt: ts2,
    updatedAt: ts2,
    linkedRunId: null,
  };

  it('getBySessionId returns messages for a session', async () => {
    const otherMsg: ConversationMessage = { ...msg1, id: makeId(3), sessionId: makeId(99) };
    await repo.bulkPut([msg1, msg2, otherMsg]);
    const msgs = await repo.getBySessionId(sessionId);
    expect(msgs).toHaveLength(2);
  });

  it('getBySessionId returns messages sorted by createdAt', async () => {
    await repo.bulkPut([msg2, msg1]);
    const msgs = await repo.getBySessionId(sessionId);
    expect(msgs[0].id).toBe(msg1.id);
    expect(msgs[1].id).toBe(msg2.id);
  });

  it('getLatestBySessionId returns limited results in reverse order', async () => {
    await repo.bulkPut([msg1, msg2]);
    const latest = await repo.getLatestBySessionId(sessionId, 1);
    expect(latest).toHaveLength(1);
    expect(latest[0].id).toBe(msg2.id);
  });

  it('getCountBySessionId returns count for a session', async () => {
    await repo.bulkPut([msg1, msg2]);
    const count = await repo.getCountBySessionId(sessionId);
    expect(count).toBe(2);
  });

  it('getCountBySessionId returns 0 for empty session', async () => {
    const count = await repo.getCountBySessionId(makeId(99));
    expect(count).toBe(0);
  });
});

describe('DexieCheckpointSummaryRepository', () => {
  let db: AppDatabase;
  let repo: DexieCheckpointSummaryRepository;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    repo = new DexieCheckpointSummaryRepository(db.checkpointSummaries);
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  const checkpoint: ConversationCheckpointSummary = {
    id: makeId(1),
    sessionId: makeId(10),
    turnRangeStart: 0,
    turnRangeEnd: 28,
    summary: 'Discussed testing approach.',
    goals: ['fix bug'],
    unresolvedItems: [],
    learnedPreferences: [],
    referencedTools: [],
    referencedSkills: [],
    extractedMemoryCandidates: [],
    createdAt: ts,
  };

  it('puts and gets a checkpoint', async () => {
    await repo.put(checkpoint);
    const result = await repo.get(checkpoint.id);
    expect(result).toBeDefined();
    expect(result!.goals).toEqual(['fix bug']);
  });

  it('getBySessionId returns checkpoints for a session', async () => {
    const other: ConversationCheckpointSummary = { ...checkpoint, id: makeId(2), sessionId: makeId(99) };
    await repo.bulkPut([checkpoint, other]);
    const results = await repo.getBySessionId(makeId(10));
    expect(results).toHaveLength(1);
  });
});
