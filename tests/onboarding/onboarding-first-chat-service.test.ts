import { describe, it, expect, beforeEach } from 'vitest';
import { createFirstChat } from '@/lib/onboarding/onboarding-first-chat-service';
import type { UUIDv7 } from '@/types';
import {
  StubConversationSessionRepository,
  StubConversationMessageRepository,
  makeIdGen,
  makeTsGen,
} from './onboarding-test-helpers';

describe('createFirstChat', () => {
  let sessionRepo: StubConversationSessionRepository;
  let messageRepo: StubConversationMessageRepository;
  let idGen: ReturnType<typeof makeIdGen>;
  let tsGen: ReturnType<typeof makeTsGen>;
  const agentId = '00000000-0000-7000-8000-000000000001' as UUIDv7;

  beforeEach(() => {
    sessionRepo = new StubConversationSessionRepository();
    messageRepo = new StubConversationMessageRepository();
    idGen = makeIdGen();
    tsGen = makeTsGen();
  });

  it('creates a session with the correct agentId', async () => {
    const result = await createFirstChat(
      { sessionRepo, messageRepo, idGen, tsGen },
      agentId,
      'en',
    );

    const session = await sessionRepo.get(result.sessionId);
    expect(session).toBeDefined();
    expect(session!.agentId).toBe(agentId);
    expect(session!.status).toBe('active');
  });

  it('creates an assistant message with status completed', async () => {
    const result = await createFirstChat(
      { sessionRepo, messageRepo, idGen, tsGen },
      agentId,
      'en',
    );

    const message = await messageRepo.get(result.messageId);
    expect(message).toBeDefined();
    expect(message!.role).toBe('assistant');
    expect(message!.status).toBe('completed');
    expect(message!.sessionId).toBe(result.sessionId);
  });

  it('creates a message with text content containing personalization questions', async () => {
    const result = await createFirstChat(
      { sessionRepo, messageRepo, idGen, tsGen },
      agentId,
      'en',
    );

    const message = await messageRepo.get(result.messageId);
    expect(message!.contentBlocks).toHaveLength(1);
    expect(message!.contentBlocks[0].type).toBe('text');

    const text = (message!.contentBlocks[0] as { type: 'text'; text: string }).text;
    expect(text.length).toBeGreaterThan(50);
    expect(text.toLowerCase()).toMatch(/name|call you|prefer|help|use/i);
  });

  it('sets the session title to Welcome', async () => {
    const result = await createFirstChat(
      { sessionRepo, messageRepo, idGen, tsGen },
      agentId,
      'en',
    );

    const session = await sessionRepo.get(result.sessionId);
    expect(session!.title).toBe('Welcome');
    expect(session!.titleSource).toBe('generated');
  });

  it('returns valid sessionId and messageId', async () => {
    const result = await createFirstChat(
      { sessionRepo, messageRepo, idGen, tsGen },
      agentId,
      'en',
    );

    expect(result.sessionId).toBeTruthy();
    expect(result.messageId).toBeTruthy();
    expect(result.sessionId).not.toBe(result.messageId);
  });

  it('creates localized content for Spanish', async () => {
    const result = await createFirstChat(
      { sessionRepo, messageRepo, idGen, tsGen },
      agentId,
      'es',
    );

    const message = await messageRepo.get(result.messageId);
    const text = (message!.contentBlocks[0] as { type: 'text'; text: string }).text;
    expect(text).toMatch(/[áéíóúñ¿¡]/i);
  });

  it('falls back to English for unknown languages', async () => {
    const result = await createFirstChat(
      { sessionRepo, messageRepo, idGen, tsGen },
      agentId,
      'xx',
    );

    const message = await messageRepo.get(result.messageId);
    const text = (message!.contentBlocks[0] as { type: 'text'; text: string }).text;
    expect(text.length).toBeGreaterThan(50);
  });

  it('welcome message does not contain technical capability details', async () => {
    const result = await createFirstChat(
      { sessionRepo, messageRepo, idGen, tsGen },
      agentId,
      'en',
    );

    const message = await messageRepo.get(result.messageId);
    const text = (message!.contentBlocks[0] as { type: 'text'; text: string }).text;
    const forbidden = [
      'LLM Provider', 'Vault', 'Scheduler', 'Marketplace',
      'Sync', 'Voice', 'API key', 'streaming', 'function calling',
    ];
    for (const term of forbidden) {
      expect(text.toLowerCase()).not.toContain(term.toLowerCase());
    }
  });
});
