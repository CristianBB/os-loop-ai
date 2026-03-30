import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, ts2, makeId } from '../db/db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieConversationSessionRepository,
  DexieConversationMessageRepository,
  DexieCheckpointSummaryRepository,
} from '@/lib/db/repositories/conversation.repository';
import {
  createSession,
  listSessions,
  getSessionWithDetails,
  renameSession,
  archiveSession,
} from '@/lib/conversations/session-service';
import type { IsoDateString, UUIDv7, ConversationMessage, ConversationCheckpointSummary } from '@/types';

describe('session-service', () => {
  let db: AppDatabase;
  let sessionRepo: DexieConversationSessionRepository;
  let messageRepo: DexieConversationMessageRepository;
  let checkpointRepo: DexieCheckpointSummaryRepository;

  const agentId = makeId(100);
  let idCounter = 0;
  const idGen = (): UUIDv7 => makeId(++idCounter);
  const tsGen = (): IsoDateString => ts;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    sessionRepo = new DexieConversationSessionRepository(db.conversationSessions);
    messageRepo = new DexieConversationMessageRepository(db.conversationMessages);
    checkpointRepo = new DexieCheckpointSummaryRepository(db.checkpointSummaries);
    idCounter = 0;
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  describe('createSession', () => {
    it('creates a session with correct agentId, status, and null title', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);

      expect(session.agentId).toBe(agentId);
      expect(session.status).toBe('active');
      expect(session.title).toBeNull();
      expect(session.titleSource).toBeNull();
      expect(session.lastMessageAt).toBeNull();
    });

    it('persists the session to the repository', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const retrieved = await sessionRepo.get(session.id);

      expect(retrieved).toBeDefined();
      expect(retrieved!.id).toBe(session.id);
    });

    it('generates unique id via idGen', async () => {
      const s1 = await createSession(sessionRepo, agentId, idGen, tsGen);
      const s2 = await createSession(sessionRepo, agentId, idGen, tsGen);

      expect(s1.id).not.toBe(s2.id);
    });

    it('sets createdAt and updatedAt from tsGen', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);

      expect(session.createdAt).toBe(ts);
      expect(session.updatedAt).toBe(ts);
    });
  });

  describe('listSessions', () => {
    it('returns sessions sorted by lastMessageAt descending (newest first)', async () => {
      const s1 = await createSession(sessionRepo, agentId, idGen, () => ts);
      // Update s1 to have a lastMessageAt
      await sessionRepo.put({ ...s1, lastMessageAt: ts });

      const s2 = await createSession(sessionRepo, agentId, idGen, () => ts2);
      await sessionRepo.put({ ...s2, lastMessageAt: ts2 });

      const sessions = await listSessions(sessionRepo);

      expect(sessions).toHaveLength(2);
      expect(sessions[0].id).toBe(s2.id);
      expect(sessions[1].id).toBe(s1.id);
    });

    it('filters by status when provided', async () => {
      const s1 = await createSession(sessionRepo, agentId, idGen, tsGen);
      const s2 = await createSession(sessionRepo, agentId, idGen, tsGen);
      await sessionRepo.put({ ...s2, status: 'archived' });

      const active = await listSessions(sessionRepo, 'active');
      expect(active).toHaveLength(1);
      expect(active[0].id).toBe(s1.id);
    });

    it('returns empty array when no sessions exist', async () => {
      const sessions = await listSessions(sessionRepo);
      expect(sessions).toEqual([]);
    });
  });

  describe('getSessionWithDetails', () => {
    it('returns session with messages and checkpoints', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);

      const msg: ConversationMessage = {
        id: makeId(50),
        sessionId: session.id,
        role: 'user',
        contentBlocks: [{ type: 'text', text: 'Hello' }],
        status: 'completed',
        toolCalls: null,
        toolResults: null,
        createdAt: ts,
        updatedAt: ts,
        linkedRunId: null,
      };
      await messageRepo.put(msg);

      const cp: ConversationCheckpointSummary = {
        id: makeId(51),
        sessionId: session.id,
        turnRangeStart: 0,
        turnRangeEnd: 5,
        summary: 'Test summary',
        goals: ['goal1'],
        unresolvedItems: [],
        learnedPreferences: [],
        referencedTools: [],
        referencedSkills: [],
        extractedMemoryCandidates: [],
        createdAt: ts,
      };
      await checkpointRepo.put(cp);

      const result = await getSessionWithDetails(sessionRepo, messageRepo, checkpointRepo, session.id);

      expect(result).not.toBeNull();
      expect(result!.session.id).toBe(session.id);
      expect(result!.messages).toHaveLength(1);
      expect(result!.checkpoints).toHaveLength(1);
    });

    it('returns null for non-existent session', async () => {
      const result = await getSessionWithDetails(sessionRepo, messageRepo, checkpointRepo, makeId(999));
      expect(result).toBeNull();
    });
  });

  describe('renameSession', () => {
    it('updates title and sets titleSource to manual', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const renamed = await renameSession(sessionRepo, session.id, 'New Title', () => ts2);

      expect(renamed.title).toBe('New Title');
      expect(renamed.titleSource).toBe('manual');
    });

    it('updates updatedAt timestamp', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const renamed = await renameSession(sessionRepo, session.id, 'New Title', () => ts2);

      expect(renamed.updatedAt).toBe(ts2);
    });

    it('throws for non-existent session', async () => {
      await expect(renameSession(sessionRepo, makeId(999), 'Title', tsGen)).rejects.toThrow();
    });
  });

  describe('archiveSession', () => {
    it('sets status to archived', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const archived = await archiveSession(sessionRepo, session.id, () => ts2);

      expect(archived.status).toBe('archived');
    });

    it('updates updatedAt timestamp', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const archived = await archiveSession(sessionRepo, session.id, () => ts2);

      expect(archived.updatedAt).toBe(ts2);
    });

    it('preserves other session data', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      await renameSession(sessionRepo, session.id, 'My Chat', tsGen);
      const archived = await archiveSession(sessionRepo, session.id, () => ts2);

      expect(archived.title).toBe('My Chat');
      expect(archived.agentId).toBe(agentId);
    });

    it('throws for non-existent session', async () => {
      await expect(archiveSession(sessionRepo, makeId(999), tsGen)).rejects.toThrow();
    });
  });
});
