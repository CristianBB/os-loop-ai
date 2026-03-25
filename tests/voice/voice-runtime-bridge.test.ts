import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString, RuntimeEvent } from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import {
  createVoiceSessionService,
  type VoiceSessionService,
} from '@/lib/voice/voice-session-service';
import { createVoiceRuntimeBridge } from '@/lib/voice/voice-runtime-bridge';
import { StubVoiceSessionRepository, makeIdGen, makeTsGen } from './voice-test-helpers';

function makeEvent(
  type: string,
  payload: Record<string, unknown>,
  idGen: () => UUIDv7,
  tsGen: () => IsoDateString,
): RuntimeEvent {
  return {
    eventId: idGen(),
    runId: idGen(),
    timestamp: tsGen(),
    type,
    payload,
  } as RuntimeEvent;
}

describe('VoiceRuntimeBridge', () => {
  let repo: StubVoiceSessionRepository;
  let eventBus: RuntimeEventBus;
  let service: VoiceSessionService;
  let idGen: () => UUIDv7;
  let tsGen: () => IsoDateString;
  const CONV_ID = '01942e8f-8e3a-7000-8000-000000000050' as UUIDv7;

  beforeEach(() => {
    repo = new StubVoiceSessionRepository();
    idGen = makeIdGen();
    tsGen = makeTsGen();
    eventBus = createRuntimeEventBus({ idGen, tsGen });
    service = createVoiceSessionService({ voiceSessionRepo: repo, eventBus, idGen, tsGen });
  });

  async function setupSessionInState(state: string): Promise<UUIDv7> {
    const session = await service.createVoiceSession(CONV_ID);
    if (state === 'idle') return session.id;
    await service.transitionState(session.id, 'listening');
    if (state === 'listening') return session.id;
    await service.transitionState(session.id, 'transcribing');
    if (state === 'transcribing') return session.id;
    await service.transitionState(session.id, 'thinking');
    if (state === 'thinking') return session.id;
    await service.transitionState(session.id, 'tool_activity');
    if (state === 'tool_activity') return session.id;
    // For speaking, go from thinking
    if (state === 'speaking') {
      // Reset: idle -> listening -> transcribing -> thinking -> speaking
      const s2 = await service.createVoiceSession(CONV_ID);
      await service.transitionState(s2.id, 'listening');
      await service.transitionState(s2.id, 'transcribing');
      await service.transitionState(s2.id, 'thinking');
      await service.transitionState(s2.id, 'speaking');
      return s2.id;
    }
    return session.id;
  }

  it('thinking.started transitions voice to thinking', async () => {
    const voiceSessionId = await setupSessionInState('transcribing');
    const bridge = createVoiceRuntimeBridge({ eventBus, voiceSessionService: service });
    const detach = bridge.attach(voiceSessionId);

    eventBus.emit(makeEvent('thinking.started', {}, idGen, tsGen));

    // Wait for async transition
    await new Promise((r) => setTimeout(r, 10));
    const session = await repo.get(voiceSessionId);
    expect(session!.status).toBe('thinking');
    detach();
  });

  it('tool.started transitions to tool_activity', async () => {
    const voiceSessionId = await setupSessionInState('thinking');
    const bridge = createVoiceRuntimeBridge({ eventBus, voiceSessionService: service });
    const detach = bridge.attach(voiceSessionId);

    eventBus.emit(makeEvent('tool.started', { toolId: 't1', toolName: 'test', args: {} }, idGen, tsGen));

    await new Promise((r) => setTimeout(r, 10));
    const session = await repo.get(voiceSessionId);
    expect(session!.status).toBe('tool_activity');
    detach();
  });

  it('tool.completed transitions back to thinking', async () => {
    const session = await service.createVoiceSession(CONV_ID);
    await service.transitionState(session.id, 'listening');
    await service.transitionState(session.id, 'transcribing');
    await service.transitionState(session.id, 'thinking');
    await service.transitionState(session.id, 'tool_activity');

    const bridge = createVoiceRuntimeBridge({ eventBus, voiceSessionService: service });
    const detach = bridge.attach(session.id);

    eventBus.emit(makeEvent('tool.completed', { toolId: 't1', result: null, duration: 100 }, idGen, tsGen));

    await new Promise((r) => setTimeout(r, 10));
    const updated = await repo.get(session.id);
    expect(updated!.status).toBe('thinking');
    detach();
  });

  it('assistant.message.started transitions to speaking', async () => {
    const voiceSessionId = await setupSessionInState('thinking');
    const bridge = createVoiceRuntimeBridge({ eventBus, voiceSessionService: service });
    const detach = bridge.attach(voiceSessionId);

    eventBus.emit(makeEvent('assistant.message.started', { messageId: 'm1' }, idGen, tsGen));

    await new Promise((r) => setTimeout(r, 10));
    const session = await repo.get(voiceSessionId);
    expect(session!.status).toBe('speaking');
    detach();
  });

  it('run.failed transitions to failed', async () => {
    const voiceSessionId = await setupSessionInState('thinking');
    const bridge = createVoiceRuntimeBridge({ eventBus, voiceSessionService: service });
    const detach = bridge.attach(voiceSessionId);

    eventBus.emit(
      makeEvent('run.failed', { error: 'LLM error', recoverable: false, partialResults: false }, idGen, tsGen),
    );

    await new Promise((r) => setTimeout(r, 10));
    const session = await repo.get(voiceSessionId);
    expect(session!.status).toBe('failed');
    detach();
  });

  it('ignores events when transition is invalid for current state', async () => {
    // Voice session in idle state — tool.started is not a valid transition
    const session = await service.createVoiceSession(CONV_ID);
    const bridge = createVoiceRuntimeBridge({ eventBus, voiceSessionService: service });
    const detach = bridge.attach(session.id);

    eventBus.emit(makeEvent('tool.started', { toolId: 't1', toolName: 'test', args: {} }, idGen, tsGen));

    await new Promise((r) => setTimeout(r, 10));
    const updated = await repo.get(session.id);
    expect(updated!.status).toBe('idle'); // unchanged
    detach();
  });

  it('detach stops listening to events', async () => {
    const voiceSessionId = await setupSessionInState('transcribing');
    const bridge = createVoiceRuntimeBridge({ eventBus, voiceSessionService: service });
    const detach = bridge.attach(voiceSessionId);
    detach();

    eventBus.emit(makeEvent('thinking.started', {}, idGen, tsGen));

    await new Promise((r) => setTimeout(r, 10));
    const session = await repo.get(voiceSessionId);
    expect(session!.status).toBe('transcribing'); // unchanged
  });
});
