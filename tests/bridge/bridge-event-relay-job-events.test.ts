import { describe, it, expect, vi } from 'vitest';
import { createBridgeEventRelay } from '@/lib/bridge/events/bridge-event-relay';
import type { BridgeEventSource } from '@/lib/bridge/events/bridge-event-source';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString, RuntimeEvent } from '@/types';

function makeMockEventSource(): BridgeEventSource & { handlers: Map<string, Set<(data: unknown, ts: string) => void>> } {
  const handlers = new Map<string, Set<(data: unknown, ts: string) => void>>();
  return {
    handlers,
    connect: vi.fn(),
    disconnect: vi.fn(),
    isConnected: vi.fn().mockReturnValue(true),
    onEvent(type: string, handler: (data: unknown, ts: string) => void) {
      let set = handlers.get(type);
      if (!set) {
        set = new Set();
        handlers.set(type, set);
      }
      set.add(handler);
      return () => { set!.delete(handler); };
    },
    onAny: vi.fn().mockReturnValue(() => {}),
  };
}

function makeMockEventBus(): RuntimeEventBus & { emitted: RuntimeEvent[] } {
  const emitted: RuntimeEvent[] = [];
  return {
    emitted,
    emit(event: RuntimeEvent) { emitted.push(event); },
    subscribe: vi.fn().mockReturnValue(() => {}),
    subscribeAll: vi.fn().mockReturnValue(() => {}),
  };
}

let idCounter = 0;
const idGen = (): UUIDv7 => `test-${++idCounter}` as UUIDv7;
const tsGen = (): IsoDateString => '2026-03-28T12:00:00.000Z' as IsoDateString;

describe('BridgeEventRelay — bridge.job events', () => {
  it('relays bridge.job.updated to RuntimeEventBus', () => {
    const eventSource = makeMockEventSource();
    const eventBus = makeMockEventBus();

    const relay = createBridgeEventRelay({
      eventSource,
      runtimeEventBus: eventBus,
      idGen,
      tsGen,
    });

    relay.start();

    // Simulate bridge.job.updated event
    const handlers = eventSource.handlers.get('bridge.job.updated');
    expect(handlers).toBeDefined();
    expect(handlers!.size).toBeGreaterThan(0);

    for (const handler of handlers!) {
      handler({ jobId: 'job-123', status: 'completed' }, '2026-03-28T12:00:00.000Z');
    }

    const jobEvents = eventBus.emitted.filter(e => e.type === 'bridge.job.updated');
    expect(jobEvents).toHaveLength(1);
    expect(jobEvents[0].payload).toEqual({ jobId: 'job-123', status: 'completed' });

    relay.stop();
  });

  it('relays bridge.job.unrecoverable to RuntimeEventBus', () => {
    const eventSource = makeMockEventSource();
    const eventBus = makeMockEventBus();

    const relay = createBridgeEventRelay({
      eventSource,
      runtimeEventBus: eventBus,
      idGen,
      tsGen,
    });

    relay.start();

    const handlers = eventSource.handlers.get('bridge.job.unrecoverable');
    expect(handlers).toBeDefined();

    for (const handler of handlers!) {
      handler({ jobId: 'job-456', reason: 'Bridge restarted' }, '2026-03-28T12:00:00.000Z');
    }

    const unrecoverableEvents = eventBus.emitted.filter(e => e.type === 'bridge.job.unrecoverable');
    expect(unrecoverableEvents).toHaveLength(1);
    expect(unrecoverableEvents[0].payload).toEqual({ jobId: 'job-456', reason: 'Bridge restarted' });

    relay.stop();
  });

  it('stop() unsubscribes all event handlers', () => {
    const eventSource = makeMockEventSource();
    const eventBus = makeMockEventBus();

    const relay = createBridgeEventRelay({
      eventSource,
      runtimeEventBus: eventBus,
      idGen,
      tsGen,
    });

    relay.start();

    // All handler sets should have entries
    expect(eventSource.handlers.get('bridge.job.updated')?.size).toBeGreaterThan(0);
    expect(eventSource.handlers.get('bridge.job.unrecoverable')?.size).toBeGreaterThan(0);

    relay.stop();

    // After stop, handler sets should be empty
    expect(eventSource.handlers.get('bridge.job.updated')?.size ?? 0).toBe(0);
    expect(eventSource.handlers.get('bridge.job.unrecoverable')?.size ?? 0).toBe(0);
  });
});
