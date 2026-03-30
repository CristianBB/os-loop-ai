import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createBridgeEventRelay } from '@/lib/bridge/events/bridge-event-relay';
import type { BridgeEventSource } from '@/lib/bridge/events/bridge-event-source';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString, RuntimeEvent } from '@/types';

let idCounter = 0;
function makeIdGen(): () => UUIDv7 {
  return () => `01942e8f-0000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

function makeTsGen(): () => IsoDateString {
  let c = 0;
  return () => `2026-03-26T12:00:${String(c++).padStart(2, '0')}.000Z` as IsoDateString;
}

type EventHandler = (data: unknown) => void;

function makeMockEventSource(): BridgeEventSource & { trigger(event: string, data: unknown): void } {
  const handlers = new Map<string, EventHandler>();

  return {
    connect: vi.fn(),
    disconnect: vi.fn(),
    isConnected: vi.fn().mockReturnValue(true),
    onEvent: vi.fn((event: string, handler: EventHandler) => {
      handlers.set(event, handler);
      return () => handlers.delete(event);
    }),
    onAny: vi.fn(() => () => {}),
    trigger(event: string, data: unknown) {
      const handler = handlers.get(event);
      if (handler) handler(data);
    },
  };
}

describe('bridge-event-relay filesystem events', () => {
  let eventSource: ReturnType<typeof makeMockEventSource>;
  let eventBus: RuntimeEventBus;
  let emittedEvents: RuntimeEvent[];

  beforeEach(() => {
    idCounter = 0;
    eventSource = makeMockEventSource();
    const idGen = makeIdGen();
    const tsGen = makeTsGen();
    eventBus = createRuntimeEventBus({ idGen, tsGen });
    emittedEvents = [];
    eventBus.subscribeAll((event) => {
      emittedEvents.push(event);
    });
  });

  it('relays filesystem.selection.completed to filesystem.handle_opened', () => {
    const relay = createBridgeEventRelay({
      eventSource,
      runtimeEventBus: eventBus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });
    relay.start();

    eventSource.trigger('filesystem.selection.completed', {
      targets: [{ id: 'target-001', kind: 'file', name: 'doc.txt' }],
    });

    const handleOpenedEvents = emittedEvents.filter(e => e.type === 'filesystem.handle_opened');
    expect(handleOpenedEvents).toHaveLength(1);
    expect(handleOpenedEvents[0].payload).toEqual({
      handleId: 'target-001',
      name: 'doc.txt',
      kind: 'file',
      skillId: 'bridge',
    });

    relay.stop();
  });

  it('relays multiple targets from filesystem.selection.completed', () => {
    const relay = createBridgeEventRelay({
      eventSource,
      runtimeEventBus: eventBus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });
    relay.start();

    eventSource.trigger('filesystem.selection.completed', {
      targets: [
        { id: 'target-001', kind: 'file', name: 'a.txt' },
        { id: 'target-002', kind: 'directory', name: 'src' },
      ],
    });

    const handleOpenedEvents = emittedEvents.filter(e => e.type === 'filesystem.handle_opened');
    expect(handleOpenedEvents).toHaveLength(2);
  });

  it('relays filesystem.target.invalidated to filesystem.handle_revoked', () => {
    const relay = createBridgeEventRelay({
      eventSource,
      runtimeEventBus: eventBus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });
    relay.start();

    eventSource.trigger('filesystem.target.invalidated', {
      targetId: 'target-001',
      reason: 'file deleted',
    });

    const revokedEvents = emittedEvents.filter(e => e.type === 'filesystem.handle_revoked');
    expect(revokedEvents).toHaveLength(1);
    expect(revokedEvents[0].payload).toEqual({
      handleId: 'target-001',
      reason: 'file deleted',
    });

    relay.stop();
  });
});
