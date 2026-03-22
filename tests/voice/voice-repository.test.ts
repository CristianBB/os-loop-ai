import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString } from '@/types';
import { StubVoiceSessionRepository, makeVoiceSession } from './voice-test-helpers';

describe('VoiceSessionRepository', () => {
  let repo: StubVoiceSessionRepository;

  beforeEach(() => {
    repo = new StubVoiceSessionRepository();
  });

  it('put and get a voice session', async () => {
    const session = makeVoiceSession();
    await repo.put(session);
    const retrieved = await repo.get(session.id);
    expect(retrieved).toEqual(session);
  });

  it('getByConversationSessionId returns matching sessions', async () => {
    const sessionId = '01942e8f-8e3a-7000-8000-000000000050' as UUIDv7;
    const otherId = '01942e8f-8e3a-7000-8000-000000000099' as UUIDv7;

    const s1 = makeVoiceSession({ conversationSessionId: sessionId });
    const s2 = makeVoiceSession({ conversationSessionId: sessionId });
    const s3 = makeVoiceSession({ conversationSessionId: otherId });

    await repo.put(s1);
    await repo.put(s2);
    await repo.put(s3);

    const results = await repo.getByConversationSessionId(sessionId);
    expect(results).toHaveLength(2);
    expect(results.map((r) => r.id)).toContain(s1.id);
    expect(results.map((r) => r.id)).toContain(s2.id);
  });

  it('getByStatus returns matching sessions', async () => {
    const s1 = makeVoiceSession({ status: 'idle' });
    const s2 = makeVoiceSession({ status: 'listening' });
    const s3 = makeVoiceSession({ status: 'idle' });

    await repo.put(s1);
    await repo.put(s2);
    await repo.put(s3);

    const idle = await repo.getByStatus('idle');
    expect(idle).toHaveLength(2);

    const listening = await repo.getByStatus('listening');
    expect(listening).toHaveLength(1);
    expect(listening[0].id).toBe(s2.id);
  });

  it('delete removes a session', async () => {
    const session = makeVoiceSession();
    await repo.put(session);
    await repo.delete(session.id);
    const retrieved = await repo.get(session.id);
    expect(retrieved).toBeUndefined();
  });

  it('count returns the number of sessions', async () => {
    await repo.put(makeVoiceSession());
    await repo.put(makeVoiceSession());
    expect(await repo.count()).toBe(2);
  });
});
