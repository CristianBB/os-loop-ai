import type {
  UUIDv7,
  IsoDateString,
  ConversationSession,
  ConversationStatus,
  ConversationMessage,
  ConversationCheckpointSummary,
} from '@/types';
import type {
  ConversationSessionRepository,
  ConversationMessageRepository,
  CheckpointSummaryRepository,
} from '@/lib/db/repositories/interfaces';

export interface SessionWithDetails {
  session: ConversationSession;
  messages: ConversationMessage[];
  checkpoints: ConversationCheckpointSummary[];
}

export async function createSession(
  repo: ConversationSessionRepository,
  agentId: UUIDv7,
  idGen: () => UUIDv7,
  tsGen: () => IsoDateString,
): Promise<ConversationSession> {
  const now = tsGen();
  const session: ConversationSession = {
    id: idGen(),
    agentId,
    title: null,
    titleSource: null,
    status: 'active',
    createdAt: now,
    updatedAt: now,
    lastMessageAt: null,
  };
  await repo.put(session);
  return session;
}

export async function listSessions(
  repo: ConversationSessionRepository,
  status?: ConversationStatus,
): Promise<ConversationSession[]> {
  return repo.listByLastMessageAt(status);
}

export async function getSessionWithDetails(
  sessionRepo: ConversationSessionRepository,
  messageRepo: ConversationMessageRepository,
  checkpointRepo: CheckpointSummaryRepository,
  sessionId: UUIDv7,
): Promise<SessionWithDetails | null> {
  const session = await sessionRepo.get(sessionId);
  if (!session) return null;

  const [messages, checkpoints] = await Promise.all([
    messageRepo.getBySessionId(sessionId),
    checkpointRepo.getBySessionId(sessionId),
  ]);

  return { session, messages, checkpoints };
}

export async function renameSession(
  repo: ConversationSessionRepository,
  sessionId: UUIDv7,
  title: string,
  tsGen: () => IsoDateString,
): Promise<ConversationSession> {
  const session = await repo.get(sessionId);
  if (!session) throw new Error(`Session not found: ${sessionId}`);

  const updated: ConversationSession = {
    ...session,
    title,
    titleSource: 'manual',
    updatedAt: tsGen(),
  };
  await repo.put(updated);
  return updated;
}

export async function archiveSession(
  repo: ConversationSessionRepository,
  sessionId: UUIDv7,
  tsGen: () => IsoDateString,
): Promise<ConversationSession> {
  const session = await repo.get(sessionId);
  if (!session) throw new Error(`Session not found: ${sessionId}`);

  const updated: ConversationSession = {
    ...session,
    status: 'archived',
    updatedAt: tsGen(),
  };
  await repo.put(updated);
  return updated;
}
