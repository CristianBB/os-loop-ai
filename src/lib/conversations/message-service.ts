import type {
  UUIDv7,
  IsoDateString,
  ConversationMessage,
  ConversationMessageContentBlock,
  TextContentBlock,
} from '@/types';
import type {
  ConversationMessageRepository,
  ConversationSessionRepository,
} from '@/lib/db/repositories/interfaces';

export async function persistUserMessage(
  messageRepo: ConversationMessageRepository,
  sessionRepo: ConversationSessionRepository,
  sessionId: UUIDv7,
  contentBlocks: ConversationMessageContentBlock[],
  idGen: () => UUIDv7,
  tsGen: () => IsoDateString,
): Promise<ConversationMessage> {
  const now = tsGen();
  const message: ConversationMessage = {
    id: idGen(),
    sessionId,
    role: 'user',
    contentBlocks,
    status: 'completed',
    toolCalls: null,
    toolResults: null,
    createdAt: now,
    updatedAt: now,
    linkedRunId: null,
  };
  await messageRepo.put(message);

  const session = await sessionRepo.get(sessionId);
  if (session) {
    await sessionRepo.put({
      ...session,
      lastMessageAt: now,
      updatedAt: now,
    });
  }

  return message;
}

export async function createStreamingMessage(
  repo: ConversationMessageRepository,
  sessionId: UUIDv7,
  idGen: () => UUIDv7,
  tsGen: () => IsoDateString,
  linkedRunId?: UUIDv7,
): Promise<ConversationMessage> {
  const now = tsGen();
  const message: ConversationMessage = {
    id: idGen(),
    sessionId,
    role: 'assistant',
    contentBlocks: [],
    status: 'pending',
    toolCalls: null,
    toolResults: null,
    createdAt: now,
    updatedAt: now,
    linkedRunId: linkedRunId ?? null,
  };
  await repo.put(message);
  return message;
}

export async function startStreaming(
  repo: ConversationMessageRepository,
  messageId: UUIDv7,
  tsGen: () => IsoDateString,
): Promise<ConversationMessage> {
  const msg = await repo.get(messageId);
  if (!msg) throw new Error(`Message not found: ${messageId}`);
  if (msg.status !== 'pending') {
    throw new Error(`Cannot start streaming: message status is '${msg.status}', expected 'pending'`);
  }

  const updated: ConversationMessage = {
    ...msg,
    status: 'streaming',
    updatedAt: tsGen(),
  };
  await repo.put(updated);
  return updated;
}

export async function appendChunk(
  repo: ConversationMessageRepository,
  messageId: UUIDv7,
  text: string,
  tsGen: () => IsoDateString,
): Promise<ConversationMessage> {
  const msg = await repo.get(messageId);
  if (!msg) throw new Error(`Message not found: ${messageId}`);
  if (msg.status !== 'streaming') {
    throw new Error(`Cannot append chunk: message status is '${msg.status}', expected 'streaming'`);
  }

  const blocks = [...msg.contentBlocks];
  const lastBlock = blocks[blocks.length - 1];

  if (lastBlock && lastBlock.type === 'text') {
    blocks[blocks.length - 1] = { type: 'text', text: (lastBlock as TextContentBlock).text + text };
  } else {
    blocks.push({ type: 'text', text });
  }

  const updated: ConversationMessage = {
    ...msg,
    contentBlocks: blocks,
    updatedAt: tsGen(),
  };
  await repo.put(updated);
  return updated;
}

export async function finalizeMessage(
  repo: ConversationMessageRepository,
  messageId: UUIDv7,
  status: 'completed' | 'failed',
  tsGen: () => IsoDateString,
): Promise<ConversationMessage> {
  const msg = await repo.get(messageId);
  if (!msg) throw new Error(`Message not found: ${messageId}`);
  if (msg.status !== 'streaming') {
    throw new Error(`Cannot finalize: message status is '${msg.status}', expected 'streaming'`);
  }

  const updated: ConversationMessage = {
    ...msg,
    status,
    updatedAt: tsGen(),
  };
  await repo.put(updated);
  return updated;
}

export async function appendContentBlock(
  repo: ConversationMessageRepository,
  messageId: UUIDv7,
  block: ConversationMessageContentBlock,
  tsGen: () => IsoDateString,
): Promise<ConversationMessage> {
  const msg = await repo.get(messageId);
  if (!msg) throw new Error(`Message not found: ${messageId}`);

  const updated: ConversationMessage = {
    ...msg,
    contentBlocks: [...msg.contentBlocks, block],
    updatedAt: tsGen(),
  };
  await repo.put(updated);
  return updated;
}
