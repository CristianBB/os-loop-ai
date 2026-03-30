import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, ts2, makeId } from '../db/db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieConversationSessionRepository,
  DexieConversationMessageRepository,
} from '@/lib/db/repositories/conversation.repository';
import { createSession } from '@/lib/conversations/session-service';
import {
  persistUserMessage,
  createStreamingMessage,
  startStreaming,
  appendChunk,
  finalizeMessage,
  appendContentBlock,
} from '@/lib/conversations/message-service';
import type { IsoDateString, UUIDv7 } from '@/types';

describe('message-service', () => {
  let db: AppDatabase;
  let sessionRepo: DexieConversationSessionRepository;
  let messageRepo: DexieConversationMessageRepository;

  const agentId = makeId(100);
  let idCounter = 0;
  const idGen = (): UUIDv7 => makeId(++idCounter);
  const tsGen = (): IsoDateString => ts;

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    sessionRepo = new DexieConversationSessionRepository(db.conversationSessions);
    messageRepo = new DexieConversationMessageRepository(db.conversationMessages);
    idCounter = 0;
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  describe('persistUserMessage', () => {
    it('creates a completed message with contentBlocks', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const blocks = [{ type: 'text' as const, text: 'Hello' }];

      const msg = await persistUserMessage(messageRepo, sessionRepo, session.id, blocks, idGen, tsGen);

      expect(msg.role).toBe('user');
      expect(msg.status).toBe('completed');
      expect(msg.contentBlocks).toEqual(blocks);
      expect(msg.sessionId).toBe(session.id);
    });

    it('updates session lastMessageAt and updatedAt', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const blocks = [{ type: 'text' as const, text: 'Hello' }];

      await persistUserMessage(messageRepo, sessionRepo, session.id, blocks, idGen, () => ts2);

      const updated = await sessionRepo.get(session.id);
      expect(updated!.lastMessageAt).toBe(ts2);
      expect(updated!.updatedAt).toBe(ts2);
    });

    it('persists the message to the repository', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const msg = await persistUserMessage(
        messageRepo,
        sessionRepo,
        session.id,
        [{ type: 'text', text: 'Test' }],
        idGen,
        tsGen,
      );

      const retrieved = await messageRepo.get(msg.id);
      expect(retrieved).toBeDefined();
      expect(retrieved!.contentBlocks[0]).toEqual({ type: 'text', text: 'Test' });
    });
  });

  describe('createStreamingMessage', () => {
    it('creates a message with status pending and empty contentBlocks', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const msg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);

      expect(msg.status).toBe('pending');
      expect(msg.role).toBe('assistant');
      expect(msg.contentBlocks).toEqual([]);
    });

    it('accepts optional linkedRunId', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const runId = makeId(200);
      const msg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen, runId);

      expect(msg.linkedRunId).toBe(runId);
    });

    it('sets linkedRunId to null when not provided', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const msg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);

      expect(msg.linkedRunId).toBeNull();
    });
  });

  describe('startStreaming', () => {
    it('transitions status from pending to streaming', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const msg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);
      const streaming = await startStreaming(messageRepo, msg.id, () => ts2);

      expect(streaming.status).toBe('streaming');
      expect(streaming.updatedAt).toBe(ts2);
    });

    it('throws if message not found', async () => {
      await expect(startStreaming(messageRepo, makeId(999), tsGen)).rejects.toThrow();
    });

    it('throws if message not in pending status', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const msg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);
      await startStreaming(messageRepo, msg.id, tsGen);

      await expect(startStreaming(messageRepo, msg.id, tsGen)).rejects.toThrow();
    });
  });

  describe('appendChunk', () => {
    it('appends text to existing TextContentBlock', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const msg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);
      await startStreaming(messageRepo, msg.id, tsGen);

      const after1 = await appendChunk(messageRepo, msg.id, 'Hello ', () => ts2);
      expect(after1.contentBlocks).toHaveLength(1);
      expect(after1.contentBlocks[0]).toEqual({ type: 'text', text: 'Hello ' });

      const after2 = await appendChunk(messageRepo, msg.id, 'world', () => ts2);
      expect(after2.contentBlocks).toHaveLength(1);
      expect(after2.contentBlocks[0]).toEqual({ type: 'text', text: 'Hello world' });
    });

    it('creates TextContentBlock if none exists', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const msg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);
      await startStreaming(messageRepo, msg.id, tsGen);

      const result = await appendChunk(messageRepo, msg.id, 'First', tsGen);
      expect(result.contentBlocks).toHaveLength(1);
      expect(result.contentBlocks[0]).toEqual({ type: 'text', text: 'First' });
    });

    it('updates updatedAt', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const msg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);
      await startStreaming(messageRepo, msg.id, tsGen);

      const result = await appendChunk(messageRepo, msg.id, 'text', () => ts2);
      expect(result.updatedAt).toBe(ts2);
    });

    it('throws if message not in streaming status', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const msg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);

      await expect(appendChunk(messageRepo, msg.id, 'text', tsGen)).rejects.toThrow();
    });
  });

  describe('finalizeMessage', () => {
    it('transitions streaming to completed', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const msg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);
      await startStreaming(messageRepo, msg.id, tsGen);
      await appendChunk(messageRepo, msg.id, 'Hello', tsGen);

      const finalized = await finalizeMessage(messageRepo, msg.id, 'completed', () => ts2);
      expect(finalized.status).toBe('completed');
      expect(finalized.updatedAt).toBe(ts2);
    });

    it('transitions streaming to failed', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const msg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);
      await startStreaming(messageRepo, msg.id, tsGen);

      const finalized = await finalizeMessage(messageRepo, msg.id, 'failed', () => ts2);
      expect(finalized.status).toBe('failed');
    });

    it('throws if message not in streaming status', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const msg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);

      await expect(finalizeMessage(messageRepo, msg.id, 'completed', tsGen)).rejects.toThrow();
    });
  });

  describe('appendContentBlock', () => {
    it('appends a content block to a completed message', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const msg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);
      await startStreaming(messageRepo, msg.id, tsGen);
      await appendChunk(messageRepo, msg.id, 'Skill created!', tsGen);
      await finalizeMessage(messageRepo, msg.id, 'completed', tsGen);

      const block = {
        type: 'skill_setup_reference' as const,
        skillId: 'skill-1',
        skillName: 'Gmail',
        requiredBindings: [{ name: 'Client ID', scope: 'google_client_id', description: 'OAuth client ID', required: true }],
      };

      const updated = await appendContentBlock(messageRepo, msg.id, block, () => ts2);
      expect(updated.contentBlocks).toHaveLength(2);
      expect(updated.contentBlocks[0].type).toBe('text');
      expect(updated.contentBlocks[1]).toEqual(block);
      expect(updated.updatedAt).toBe(ts2);
    });

    it('persists the appended block to the repository', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      const msg = await createStreamingMessage(messageRepo, session.id, idGen, tsGen);
      await startStreaming(messageRepo, msg.id, tsGen);
      await appendChunk(messageRepo, msg.id, 'Done', tsGen);
      await finalizeMessage(messageRepo, msg.id, 'completed', tsGen);

      const block = {
        type: 'skill_setup_reference' as const,
        skillId: 'skill-2',
        skillName: 'Slack',
        requiredBindings: [],
      };

      await appendContentBlock(messageRepo, msg.id, block, tsGen);

      const retrieved = await messageRepo.get(msg.id);
      expect(retrieved!.contentBlocks).toHaveLength(2);
      expect(retrieved!.contentBlocks[1].type).toBe('skill_setup_reference');
    });

    it('throws if message not found', async () => {
      const block = { type: 'text' as const, text: 'test' };
      await expect(appendContentBlock(messageRepo, makeId(999), block, tsGen)).rejects.toThrow();
    });
  });
});
