import type { IsoDateString } from '@/types';
import type { ConversationMessageRepository, AgentRunRepository } from '@/lib/db/repositories/interfaces';

export interface RecoverySummary {
  interruptedMessages: number;
  failedMessages: number;
  failedRuns: number;
}

function hasTextContent(contentBlocks: Array<{ type: string; text?: string }>): boolean {
  return contentBlocks.some(
    (block) => block.type === 'text' && typeof block.text === 'string' && block.text.length > 0,
  );
}

export async function recoverOrphanedState(
  messageRepo: ConversationMessageRepository,
  runRepo: AgentRunRepository,
  tsGen: () => IsoDateString,
): Promise<RecoverySummary> {
  const summary: RecoverySummary = {
    interruptedMessages: 0,
    failedMessages: 0,
    failedRuns: 0,
  };

  const now = tsGen();

  // Recover streaming messages
  const streamingMessages = await messageRepo.getByStatus('streaming');
  for (const msg of streamingMessages) {
    if (hasTextContent(msg.contentBlocks as Array<{ type: string; text?: string }>)) {
      await messageRepo.put({
        ...msg,
        status: 'interrupted',
        contentBlocks: [
          ...msg.contentBlocks,
          {
            type: 'system_note' as const,
            note: 'This response was interrupted by a page reload.',
            severity: 'warning' as const,
          },
        ],
        updatedAt: now,
      });
      summary.interruptedMessages++;
    } else {
      await messageRepo.put({
        ...msg,
        status: 'failed',
        updatedAt: now,
      });
      summary.failedMessages++;
    }
  }

  // Recover pending messages
  const pendingMessages = await messageRepo.getByStatus('pending');
  for (const msg of pendingMessages) {
    await messageRepo.put({
      ...msg,
      status: 'failed',
      updatedAt: now,
    });
    summary.failedMessages++;
  }

  // Recover running agent runs
  const runningRuns = await runRepo.getByStatus('running');
  for (const run of runningRuns) {
    await runRepo.put({
      ...run,
      status: 'failed',
      error: 'Run interrupted by page reload',
      completedAt: now,
    });
    summary.failedRuns++;
  }

  return summary;
}
