import type {
  ConversationSessionRepository,
  ConversationMessageRepository,
} from '@/lib/db/repositories/interfaces';
import type { UUIDv7, IsoDateString, ConversationSession, ConversationMessage } from '@/types';
import { buildWelcomeMessage } from './capability-aware-welcome';

export interface FirstChatDeps {
  sessionRepo: ConversationSessionRepository;
  messageRepo: ConversationMessageRepository;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export async function createFirstChat(
  deps: FirstChatDeps,
  agentId: UUIDv7,
  language: string,
): Promise<{ sessionId: UUIDv7; messageId: UUIDv7 }> {
  const { sessionRepo, messageRepo, idGen, tsGen } = deps;
  const now = tsGen();

  const sessionId = idGen();
  const session: ConversationSession = {
    id: sessionId,
    agentId,
    title: WELCOME_TITLES[language] ?? WELCOME_TITLES.en,
    titleSource: 'generated',
    status: 'active',
    createdAt: now,
    updatedAt: now,
    lastMessageAt: now,
  };
  await sessionRepo.put(session);

  const messageId = idGen();
  const welcomeText = buildWelcomeMessage(language);
  const message: ConversationMessage = {
    id: messageId,
    sessionId,
    role: 'assistant',
    contentBlocks: [{ type: 'text', text: welcomeText }],
    status: 'completed',
    toolCalls: null,
    toolResults: null,
    createdAt: now,
    updatedAt: now,
    linkedRunId: null,
  };
  await messageRepo.put(message);

  return { sessionId, messageId };
}

const WELCOME_TITLES: Record<string, string> = {
  en: 'Welcome',
  es: 'Bienvenida',
  fr: 'Bienvenue',
  de: 'Willkommen',
  pt: 'Bem-vindo',
  ja: 'ようこそ',
  zh: '欢迎',
  ko: '환영합니다',
};
