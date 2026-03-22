import type {
  UUIDv7,
  IsoDateString,
  ConversationMessage,
  ConversationCheckpointSummary,
  ConversationCompactionResult,
} from '@/types';
import type {
  ConversationMessageRepository,
  CheckpointSummaryRepository,
} from '@/lib/db/repositories/interfaces';

export interface CompactionConfig {
  maxMessages: number;
  preserveRecentCount: number;
}

export type Summarizer = (
  messages: ConversationMessage[],
) => Promise<Omit<ConversationCheckpointSummary, 'id' | 'sessionId' | 'createdAt'>>;

export async function shouldCompact(
  messageRepo: ConversationMessageRepository,
  sessionId: UUIDv7,
  config: CompactionConfig,
): Promise<boolean> {
  const count = await messageRepo.getCountBySessionId(sessionId);
  return count > config.maxMessages;
}

export async function runCompaction(
  messageRepo: ConversationMessageRepository,
  checkpointRepo: CheckpointSummaryRepository,
  sessionId: UUIDv7,
  config: CompactionConfig,
  summarizer: Summarizer,
  idGen: () => UUIDv7,
  tsGen: () => IsoDateString,
): Promise<ConversationCompactionResult> {
  const jobId = idGen();
  const now = tsGen();

  const allMessages = await messageRepo.getBySessionId(sessionId);
  const toCompactCount = allMessages.length - config.preserveRecentCount;

  if (toCompactCount <= 0) {
    return {
      jobId,
      sessionId,
      status: 'completed',
      messagesProcessed: 0,
      checkpointId: null,
      error: null,
      completedAt: now,
    };
  }

  const messagesToCompact = allMessages.slice(0, toCompactCount);

  try {
    const summaryData = await summarizer(messagesToCompact);

    const checkpoint: ConversationCheckpointSummary = {
      id: idGen(),
      sessionId,
      turnRangeStart: 0,
      turnRangeEnd: toCompactCount - 1,
      summary: summaryData.summary,
      goals: summaryData.goals,
      unresolvedItems: summaryData.unresolvedItems,
      learnedPreferences: summaryData.learnedPreferences,
      referencedTools: summaryData.referencedTools,
      referencedSkills: summaryData.referencedSkills,
      extractedMemoryCandidates: summaryData.extractedMemoryCandidates,
      createdAt: now,
    };

    await checkpointRepo.put(checkpoint);

    return {
      jobId,
      sessionId,
      status: 'completed',
      messagesProcessed: toCompactCount,
      checkpointId: checkpoint.id,
      error: null,
      completedAt: now,
    };
  } catch (err) {
    return {
      jobId,
      sessionId,
      status: 'failed',
      messagesProcessed: 0,
      checkpointId: null,
      error: err instanceof Error ? err.message : String(err),
      completedAt: now,
    };
  }
}
