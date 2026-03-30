import type {
  UUIDv7,
  IsoDateString,
  ConversationMessage,
  ConversationTitleSuggestion,
  TitleSource,
  TextContentBlock,
} from '@/types';
import type {
  ConversationSessionRepository,
  ConversationMessageRepository,
} from '@/lib/db/repositories/interfaces';

export interface TitleGenerator {
  generate(messages: ConversationMessage[]): Promise<string>;
}

const FALLBACK_MAX_LENGTH = 50;

export function generateFallbackTitle(messages: ConversationMessage[]): string {
  const firstUserMsg = messages.find((m) => m.role === 'user');
  if (!firstUserMsg) return 'New conversation';

  const textBlock = firstUserMsg.contentBlocks.find((b) => b.type === 'text') as TextContentBlock | undefined;
  if (!textBlock || !textBlock.text.trim()) return 'New conversation';

  const text = textBlock.text.trim();
  if (text.length <= FALLBACK_MAX_LENGTH) return text;
  return text.slice(0, FALLBACK_MAX_LENGTH) + '...';
}

export async function maybeGenerateTitle(
  sessionRepo: ConversationSessionRepository,
  messageRepo: ConversationMessageRepository,
  sessionId: UUIDv7,
  generator: TitleGenerator | null,
  tsGen: () => IsoDateString,
): Promise<ConversationTitleSuggestion | null> {
  const session = await sessionRepo.get(sessionId);
  if (!session) return null;
  if (session.title !== null) return null;

  const messages = await messageRepo.getBySessionId(sessionId);
  const hasUser = messages.some((m) => m.role === 'user');
  const hasAssistant = messages.some((m) => m.role === 'assistant');
  if (!hasUser || !hasAssistant) return null;

  let title: string;
  let titleSource: TitleSource;

  if (generator) {
    try {
      title = await generator.generate(messages);
      titleSource = 'generated';
    } catch {
      title = generateFallbackTitle(messages);
      titleSource = 'fallback';
    }
  } else {
    title = generateFallbackTitle(messages);
    titleSource = 'fallback';
  }

  await sessionRepo.put({
    ...session,
    title,
    titleSource,
    updatedAt: tsGen(),
  });

  return {
    sessionId,
    title,
    source: 'generated',
  };
}
