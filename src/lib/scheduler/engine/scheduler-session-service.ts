import type { UUIDv7, IsoDateString, ScheduledTask, ConversationSession } from '@/types';
import type { ConversationSessionRepository } from '@/lib/db/repositories/interfaces';

const SCHEDULER_AGENT_ID = '00000000-0000-7000-8000-000000000001' as UUIDv7;

/**
 * Create or reuse a dedicated conversation session for a scheduled task.
 * Sessions are identified by a title matching the task name prefixed with "[Scheduler]".
 */
export async function createSessionForScheduledTask(
  sessionRepo: ConversationSessionRepository,
  task: ScheduledTask,
  idGen: () => UUIDv7,
  tsGen: () => IsoDateString,
): Promise<UUIDv7> {
  const schedulerTitle = `[Scheduler] ${task.name}`;

  // Look for existing session with matching title
  const sessions = await sessionRepo.getByStatus('active');
  const existing = sessions.find((s) => s.title === schedulerTitle);
  if (existing) return existing.id;

  // Create new session
  const now = tsGen();
  const session: ConversationSession = {
    id: idGen(),
    agentId: SCHEDULER_AGENT_ID,
    title: schedulerTitle,
    titleSource: 'manual',
    status: 'active',
    createdAt: now,
    updatedAt: now,
    lastMessageAt: null,
  };

  await sessionRepo.put(session);
  return session.id;
}
