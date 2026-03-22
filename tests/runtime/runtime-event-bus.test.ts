import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { RuntimeEventOf, RuntimeEvent, UUIDv7, IsoDateString } from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { StubRuntimeEventLogRepository, makeSequentialIdGen, makeTimestampGen } from './runtime-test-helpers';

function makeEvent<T extends 'run.created'>(
  type: T,
  payload: { sessionId: string; trigger: 'user_message' },
): RuntimeEventOf<T> {
  return {
    eventId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
    runId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
    timestamp: '2025-01-15T10:30:00.000Z' as IsoDateString,
    type,
    payload,
  } as RuntimeEventOf<T>;
}

function makeThinkingEvent(): RuntimeEventOf<'thinking.started'> {
  return {
    eventId: '01942e8f-8e3a-7000-8000-000000000003' as UUIDv7,
    runId: '01942e8f-8e3a-7000-8000-000000000002' as UUIDv7,
    timestamp: '2025-01-15T10:30:01.000Z' as IsoDateString,
    type: 'thinking.started',
    payload: {},
  };
}

describe('RuntimeEventBus', () => {
  let idGen: () => UUIDv7;
  let tsGen: () => IsoDateString;

  beforeEach(() => {
    idGen = makeSequentialIdGen();
    tsGen = makeTimestampGen();
  });

  it('subscribe receives events of the matching type', () => {
    const bus = createRuntimeEventBus({ idGen, tsGen });
    const received: RuntimeEventOf<'run.created'>[] = [];
    bus.subscribe('run.created', (e) => received.push(e));

    const event = makeEvent('run.created', { sessionId: 's1', trigger: 'user_message' });
    bus.emit(event);

    expect(received).toHaveLength(1);
    expect(received[0]).toBe(event);
  });

  it('subscribe does not receive events of a different type', () => {
    const bus = createRuntimeEventBus({ idGen, tsGen });
    const received: unknown[] = [];
    bus.subscribe('run.completed', (e) => received.push(e));

    const event = makeEvent('run.created', { sessionId: 's1', trigger: 'user_message' });
    bus.emit(event);

    expect(received).toHaveLength(0);
  });

  it('subscribeAll receives every event regardless of type', () => {
    const bus = createRuntimeEventBus({ idGen, tsGen });
    const received: RuntimeEvent[] = [];
    bus.subscribeAll((e) => received.push(e));

    const event1 = makeEvent('run.created', { sessionId: 's1', trigger: 'user_message' });
    const event2 = makeThinkingEvent();
    bus.emit(event1);
    bus.emit(event2);

    expect(received).toHaveLength(2);
    expect(received[0].type).toBe('run.created');
    expect(received[1].type).toBe('thinking.started');
  });

  it('unsubscribe from typed subscription stops delivery', () => {
    const bus = createRuntimeEventBus({ idGen, tsGen });
    const received: unknown[] = [];
    const unsub = bus.subscribe('run.created', (e) => received.push(e));

    const event = makeEvent('run.created', { sessionId: 's1', trigger: 'user_message' });
    bus.emit(event);
    expect(received).toHaveLength(1);

    unsub();
    bus.emit(event);
    expect(received).toHaveLength(1);
  });

  it('unsubscribe from subscribeAll stops delivery', () => {
    const bus = createRuntimeEventBus({ idGen, tsGen });
    const received: RuntimeEvent[] = [];
    const unsub = bus.subscribeAll((e) => received.push(e));

    bus.emit(makeEvent('run.created', { sessionId: 's1', trigger: 'user_message' }));
    expect(received).toHaveLength(1);

    unsub();
    bus.emit(makeThinkingEvent());
    expect(received).toHaveLength(1);
  });

  it('multiple subscribers all receive the event', () => {
    const bus = createRuntimeEventBus({ idGen, tsGen });
    const received1: unknown[] = [];
    const received2: unknown[] = [];
    bus.subscribe('run.created', (e) => received1.push(e));
    bus.subscribe('run.created', (e) => received2.push(e));

    bus.emit(makeEvent('run.created', { sessionId: 's1', trigger: 'user_message' }));

    expect(received1).toHaveLength(1);
    expect(received2).toHaveLength(1);
  });

  it('emit with no subscribers does not throw', () => {
    const bus = createRuntimeEventBus({ idGen, tsGen });
    expect(() => {
      bus.emit(makeEvent('run.created', { sessionId: 's1', trigger: 'user_message' }));
    }).not.toThrow();
  });

  it('persists events to RuntimeEventLogRepository when provided', async () => {
    const repo = new StubRuntimeEventLogRepository();
    const bus = createRuntimeEventBus({ idGen, tsGen, eventLogRepo: repo });

    bus.emit(makeEvent('run.created', { sessionId: 's1', trigger: 'user_message' }));

    // Persistence is fire-and-forget; wait for microtask
    await new Promise((r) => setTimeout(r, 0));

    const all = await repo.getAll();
    expect(all).toHaveLength(1);
    expect(all[0].type).toBe('run.created');
    expect(all[0].runId).toBe('01942e8f-8e3a-7000-8000-000000000002');
  });

  it('works without persistence repo', () => {
    const bus = createRuntimeEventBus({ idGen, tsGen });
    const received: RuntimeEvent[] = [];
    bus.subscribeAll((e) => received.push(e));

    bus.emit(makeEvent('run.created', { sessionId: 's1', trigger: 'user_message' }));
    expect(received).toHaveLength(1);
  });
});
