import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, ts2, makeId } from '../db/db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieConversationSessionRepository,
  DexieConversationMessageRepository,
} from '@/lib/db/repositories/conversation.repository';
import { createSession } from '@/lib/conversations/session-service';
import { persistUserMessage, createStreamingMessage, startStreaming, appendChunk, finalizeMessage } from '@/lib/conversations/message-service';
import {
  generateFallbackTitle,
  maybeGenerateTitle,
  type TitleGenerator,
} from '@/lib/conversations/title-service';
import type { IsoDateString, UUIDv7, ConversationMessage } from '@/types';

describe('title-service', () => {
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

  function makeCompletedMessage(sessionId: UUIDv7, role: 'user' | 'assistant', text: string): ConversationMessage {
    return {
      id: idGen(),
      sessionId,
      role,
      contentBlocks: [{ type: 'text', text }],
      status: 'completed',
      toolCalls: null,
      toolResults: null,
      createdAt: ts,
      updatedAt: ts,
      linkedRunId: null,
    };
  }

  describe('generateFallbackTitle', () => {
    it('truncates first user message to ~50 chars with ellipsis', () => {
      const longText = 'A'.repeat(80);
      const messages: ConversationMessage[] = [makeCompletedMessage(makeId(1), 'user', longText)];
      const title = generateFallbackTitle(messages);

      expect(title.length).toBeLessThanOrEqual(53); // 50 + '...'
      expect(title.endsWith('...')).toBe(true);
    });

    it('returns full text if under 50 chars', () => {
      const messages: ConversationMessage[] = [makeCompletedMessage(makeId(1), 'user', 'Short message')];
      const title = generateFallbackTitle(messages);

      expect(title).toBe('Short message');
    });

    it('returns New conversation if no user messages', () => {
      const messages: ConversationMessage[] = [makeCompletedMessage(makeId(1), 'assistant', 'Hello')];
      const title = generateFallbackTitle(messages);

      expect(title).toBe('New conversation');
    });

    it('returns New conversation for empty messages', () => {
      const title = generateFallbackTitle([]);
      expect(title).toBe('New conversation');
    });
  });

  describe('maybeGenerateTitle', () => {
    it('does nothing if session already has a title', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      await sessionRepo.put({ ...session, title: 'Existing', titleSource: 'manual' });

      const result = await maybeGenerateTitle(sessionRepo, messageRepo, session.id, null, tsGen);
      expect(result).toBeNull();
    });

    it('does nothing if fewer than 2 messages', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      await messageRepo.put(makeCompletedMessage(session.id, 'user', 'Hello'));

      const result = await maybeGenerateTitle(sessionRepo, messageRepo, session.id, null, tsGen);
      expect(result).toBeNull();
    });

    it('uses LLM generator and sets titleSource to generated on success', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      await messageRepo.put(makeCompletedMessage(session.id, 'user', 'Hello'));
      await messageRepo.put(makeCompletedMessage(session.id, 'assistant', 'Hi there'));

      const generator: TitleGenerator = {
        generate: async () => 'LLM Generated Title',
      };

      const result = await maybeGenerateTitle(sessionRepo, messageRepo, session.id, generator, () => ts2);

      expect(result).not.toBeNull();
      expect(result!.title).toBe('LLM Generated Title');
      expect(result!.source).toBe('generated');

      const updated = await sessionRepo.get(session.id);
      expect(updated!.title).toBe('LLM Generated Title');
      expect(updated!.titleSource).toBe('generated');
    });

    it('falls back to deterministic title on LLM failure with titleSource fallback', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      await messageRepo.put(makeCompletedMessage(session.id, 'user', 'Help me debug this function'));
      await messageRepo.put(makeCompletedMessage(session.id, 'assistant', 'Sure'));

      const generator: TitleGenerator = {
        generate: async () => { throw new Error('LLM unavailable'); },
      };

      const result = await maybeGenerateTitle(sessionRepo, messageRepo, session.id, generator, () => ts2);

      expect(result).not.toBeNull();
      expect(result!.title).toBe('Help me debug this function');

      const updated = await sessionRepo.get(session.id);
      expect(updated!.titleSource).toBe('fallback');
    });

    it('uses fallback when generator is null', async () => {
      const session = await createSession(sessionRepo, agentId, idGen, tsGen);
      await messageRepo.put(makeCompletedMessage(session.id, 'user', 'Hello'));
      await messageRepo.put(makeCompletedMessage(session.id, 'assistant', 'Hi'));

      const result = await maybeGenerateTitle(sessionRepo, messageRepo, session.id, null, () => ts2);

      expect(result).not.toBeNull();
      expect(result!.title).toBe('Hello');

      const updated = await sessionRepo.get(session.id);
      expect(updated!.titleSource).toBe('fallback');
    });
  });
});
