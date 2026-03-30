import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { uniqueDbName, ts, makeId } from '../db/db-test-helpers';
import { AppDatabase } from '@/lib/db/database';
import {
  DexieConversationMessageRepository,
  DexieCheckpointSummaryRepository,
} from '@/lib/db/repositories/conversation.repository';
import {
  shouldCompact,
  runCompaction,
  type CompactionConfig,
  type Summarizer,
} from '@/lib/conversations/compaction-service';
import type { IsoDateString, UUIDv7, ConversationMessage } from '@/types';

describe('compaction-service', () => {
  let db: AppDatabase;
  let messageRepo: DexieConversationMessageRepository;
  let checkpointRepo: DexieCheckpointSummaryRepository;

  const sessionId = makeId(10);
  let idCounter = 200;
  const idGen = (): UUIDv7 => makeId(++idCounter);
  const tsGen = (): IsoDateString => ts;

  const config: CompactionConfig = {
    maxMessages: 40,
    preserveRecentCount: 12,
  };

  beforeEach(() => {
    db = new AppDatabase(uniqueDbName());
    messageRepo = new DexieConversationMessageRepository(db.conversationMessages);
    checkpointRepo = new DexieCheckpointSummaryRepository(db.checkpointSummaries);
    idCounter = 200;
  });

  afterEach(async () => {
    db.close();
    await db.delete();
  });

  function makeMessages(count: number): ConversationMessage[] {
    const msgs: ConversationMessage[] = [];
    for (let i = 0; i < count; i++) {
      const time = new Date(Date.parse(ts) + i * 1000).toISOString() as IsoDateString;
      msgs.push({
        id: makeId(i + 1),
        sessionId,
        role: i % 2 === 0 ? 'user' : 'assistant',
        contentBlocks: [{ type: 'text', text: `Message ${i}` }],
        status: 'completed',
        toolCalls: null,
        toolResults: null,
        createdAt: time,
        updatedAt: time,
        linkedRunId: null,
      });
    }
    return msgs;
  }

  const fakeSummarizer: Summarizer = async (messages) => ({
    turnRangeStart: 0,
    turnRangeEnd: messages.length - 1,
    summary: 'Compacted summary of conversation.',
    goals: ['goal1'],
    unresolvedItems: ['item1'],
    learnedPreferences: ['pref1'],
    referencedTools: ['tool1'],
    referencedSkills: ['skill1'],
    extractedMemoryCandidates: ['candidate1'],
  });

  describe('shouldCompact', () => {
    it('returns false when message count <= maxMessages', async () => {
      await messageRepo.bulkPut(makeMessages(30));
      const result = await shouldCompact(messageRepo, sessionId, config);
      expect(result).toBe(false);
    });

    it('returns true when message count > maxMessages', async () => {
      await messageRepo.bulkPut(makeMessages(41));
      const result = await shouldCompact(messageRepo, sessionId, config);
      expect(result).toBe(true);
    });

    it('returns false when exactly at threshold', async () => {
      await messageRepo.bulkPut(makeMessages(40));
      const result = await shouldCompact(messageRepo, sessionId, config);
      expect(result).toBe(false);
    });
  });

  describe('runCompaction', () => {
    it('creates checkpoint summary with all required fields', async () => {
      const msgs = makeMessages(50);
      await messageRepo.bulkPut(msgs);

      const result = await runCompaction(
        messageRepo,
        checkpointRepo,
        sessionId,
        config,
        fakeSummarizer,
        idGen,
        tsGen,
      );

      expect(result.status).toBe('completed');
      expect(result.checkpointId).not.toBeNull();

      const checkpoint = await checkpointRepo.get(result.checkpointId!);
      expect(checkpoint).toBeDefined();
      expect(checkpoint!.sessionId).toBe(sessionId);
      expect(checkpoint!.summary).toBe('Compacted summary of conversation.');
      expect(checkpoint!.goals).toEqual(['goal1']);
      expect(checkpoint!.unresolvedItems).toEqual(['item1']);
      expect(checkpoint!.learnedPreferences).toEqual(['pref1']);
      expect(checkpoint!.referencedTools).toEqual(['tool1']);
      expect(checkpoint!.referencedSkills).toEqual(['skill1']);
      expect(checkpoint!.extractedMemoryCandidates).toEqual(['candidate1']);
    });

    it('preserves last preserveRecentCount raw messages (not included in checkpoint range)', async () => {
      const msgs = makeMessages(50);
      await messageRepo.bulkPut(msgs);

      const result = await runCompaction(
        messageRepo,
        checkpointRepo,
        sessionId,
        config,
        fakeSummarizer,
        idGen,
        tsGen,
      );

      expect(result.messagesProcessed).toBe(38); // 50 - 12 = 38

      const checkpoint = await checkpointRepo.get(result.checkpointId!);
      expect(checkpoint!.turnRangeStart).toBe(0);
      expect(checkpoint!.turnRangeEnd).toBe(37); // 0-indexed, covers first 38 messages
    });

    it('does NOT delete original messages', async () => {
      const msgs = makeMessages(50);
      await messageRepo.bulkPut(msgs);

      await runCompaction(messageRepo, checkpointRepo, sessionId, config, fakeSummarizer, idGen, tsGen);

      const allMessages = await messageRepo.getBySessionId(sessionId);
      expect(allMessages).toHaveLength(50);
    });

    it('records turnRangeStart and turnRangeEnd correctly', async () => {
      const msgs = makeMessages(50);
      await messageRepo.bulkPut(msgs);

      const result = await runCompaction(
        messageRepo,
        checkpointRepo,
        sessionId,
        config,
        fakeSummarizer,
        idGen,
        tsGen,
      );

      const checkpoint = await checkpointRepo.get(result.checkpointId!);
      expect(checkpoint!.turnRangeStart).toBe(0);
      expect(checkpoint!.turnRangeEnd).toBe(37);
    });

    it('handles summarizer failure with status failed', async () => {
      const msgs = makeMessages(50);
      await messageRepo.bulkPut(msgs);

      const failingSummarizer: Summarizer = async () => {
        throw new Error('Summarizer failed');
      };

      const result = await runCompaction(
        messageRepo,
        checkpointRepo,
        sessionId,
        config,
        failingSummarizer,
        idGen,
        tsGen,
      );

      expect(result.status).toBe('failed');
      expect(result.error).toBe('Summarizer failed');
      expect(result.checkpointId).toBeNull();
    });

    it('returns early if nothing to compact', async () => {
      const msgs = makeMessages(10);
      await messageRepo.bulkPut(msgs);

      const result = await runCompaction(
        messageRepo,
        checkpointRepo,
        sessionId,
        config,
        fakeSummarizer,
        idGen,
        tsGen,
      );

      expect(result.status).toBe('completed');
      expect(result.messagesProcessed).toBe(0);
      expect(result.checkpointId).toBeNull();
    });

    it('records messagesProcessed count accurately', async () => {
      const msgs = makeMessages(50);
      await messageRepo.bulkPut(msgs);

      const result = await runCompaction(
        messageRepo,
        checkpointRepo,
        sessionId,
        config,
        fakeSummarizer,
        idGen,
        tsGen,
      );

      expect(result.messagesProcessed).toBe(38);
    });
  });
});
