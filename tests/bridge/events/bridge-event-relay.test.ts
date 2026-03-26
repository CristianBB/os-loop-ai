import { describe, it, expect, vi } from 'vitest';
import { createBridgeEventRelay } from '@/lib/bridge/events/bridge-event-relay';
import type { BridgeEventSource } from '@/lib/bridge/events/bridge-event-source';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString, RuntimeEvent } from '@/types';

describe('BridgeEventRelay', () => {
  let idCounter: number;

  function makeIdGen(): () => UUIDv7 {
    idCounter = 0;
    return () => `id-${++idCounter}` as UUIDv7;
  }

  function makeTsGen(): () => IsoDateString {
    return () => '2026-03-26T12:00:00.000Z' as IsoDateString;
  }

  function makeMockEventSource(): BridgeEventSource & {
    _handlers: Map<string, Set<Function>>;
    _simulateEvent: (type: string, data: unknown) => void;
  } {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const handlers = new Map<string, Set<any>>();

    return {
      _handlers: handlers,
      _simulateEvent(type: string, data: unknown) {
        const set = handlers.get(type);
        if (set) {
          for (const h of set) h(data, '2026-03-26T12:00:00.000Z');
        }
      },
      connect: vi.fn(),
      disconnect: vi.fn(),
      onEvent: vi.fn((type: string, handler: Function) => {
        let set = handlers.get(type);
        if (!set) { set = new Set(); handlers.set(type, set); }
        set.add(handler);
        return () => { set!.delete(handler); };
      }),
      onAny: vi.fn(() => () => {}),
      isConnected: vi.fn(() => true),
    };
  }

  function makeMockEventBus(): RuntimeEventBus & { emitted: RuntimeEvent[] } {
    const emitted: RuntimeEvent[] = [];
    return {
      emitted,
      subscribe: vi.fn(() => () => {}),
      subscribeAll: vi.fn(() => () => {}),
      emit: vi.fn((event: RuntimeEvent) => { emitted.push(event); }),
    };
  }

  it('relays mcp.server.connected to RuntimeEventBus', () => {
    const source = makeMockEventSource();
    const bus = makeMockEventBus();

    const relay = createBridgeEventRelay({
      eventSource: source,
      runtimeEventBus: bus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });

    relay.start();

    source._simulateEvent('mcp.server.connected', {
      serverId: 'srv-1',
      displayName: 'Test Server',
      toolCount: 5,
    });

    expect(bus.emitted).toHaveLength(1);
    expect(bus.emitted[0].type).toBe('mcp.server.connected');
    expect(bus.emitted[0].payload).toMatchObject({
      serverId: 'srv-1',
      serverName: 'Test Server',
      toolCount: 5,
    });
  });

  it('relays mcp.server.disconnected', () => {
    const source = makeMockEventSource();
    const bus = makeMockEventBus();

    const relay = createBridgeEventRelay({
      eventSource: source,
      runtimeEventBus: bus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });

    relay.start();
    source._simulateEvent('mcp.server.disconnected', {
      serverId: 'srv-1',
      displayName: 'Test',
      reason: 'bridge shutdown',
    });

    expect(bus.emitted).toHaveLength(1);
    expect(bus.emitted[0].type).toBe('mcp.server.disconnected');
  });

  it('relays mcp.server.error', () => {
    const source = makeMockEventSource();
    const bus = makeMockEventBus();

    const relay = createBridgeEventRelay({
      eventSource: source,
      runtimeEventBus: bus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });

    relay.start();
    source._simulateEvent('mcp.server.error', {
      serverId: 'srv-1',
      displayName: 'Test',
      error: 'connection lost',
    });

    expect(bus.emitted).toHaveLength(1);
    expect(bus.emitted[0].type).toBe('mcp.server.error');
  });

  it('relays awake.acquired as wake_lock.acquired', () => {
    const source = makeMockEventSource();
    const bus = makeMockEventBus();

    const relay = createBridgeEventRelay({
      eventSource: source,
      runtimeEventBus: bus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });

    relay.start();
    source._simulateEvent('awake.acquired', {
      lockId: 'lock-1',
      mode: 'prevent-display-sleep',
      reason: 'agent run',
    });

    expect(bus.emitted).toHaveLength(1);
    expect(bus.emitted[0].type).toBe('wake_lock.acquired');
  });

  it('relays awake.released as wake_lock.released', () => {
    const source = makeMockEventSource();
    const bus = makeMockEventBus();

    const relay = createBridgeEventRelay({
      eventSource: source,
      runtimeEventBus: bus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });

    relay.start();
    source._simulateEvent('awake.released', { lockId: 'lock-1' });

    expect(bus.emitted).toHaveLength(1);
    expect(bus.emitted[0].type).toBe('wake_lock.released');
  });

  it('relays scheduler.task.created', () => {
    const source = makeMockEventSource();
    const bus = makeMockEventBus();

    const relay = createBridgeEventRelay({
      eventSource: source,
      runtimeEventBus: bus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });

    relay.start();
    source._simulateEvent('scheduler.task.created', {
      taskId: 'task-1',
      schedule: '0 * * * *',
    });

    expect(bus.emitted).toHaveLength(1);
    expect(bus.emitted[0].type).toBe('scheduler.task_created');
  });

  it('relays scheduler.task.triggered', () => {
    const source = makeMockEventSource();
    const bus = makeMockEventBus();

    const relay = createBridgeEventRelay({
      eventSource: source,
      runtimeEventBus: bus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });

    relay.start();
    source._simulateEvent('scheduler.task.triggered', {
      taskId: 'task-1',
      runId: 'run-1',
      scheduledAt: '2026-03-26T12:00:00.000Z',
    });

    expect(bus.emitted).toHaveLength(1);
    expect(bus.emitted[0].type).toBe('scheduler.task_triggered');
  });

  it('does NOT relay bridge.ready events', () => {
    const source = makeMockEventSource();
    const bus = makeMockEventBus();

    const relay = createBridgeEventRelay({
      eventSource: source,
      runtimeEventBus: bus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });

    relay.start();

    // bridge.ready is not subscribed by the relay, so handler won't exist
    source._simulateEvent('bridge.ready', {
      instanceId: 'inst-1',
      protocolVersion: 'osloop.bridge.v1',
    });

    expect(bus.emitted).toHaveLength(0);
  });

  it('does NOT relay bridge.session.expiring events', () => {
    const source = makeMockEventSource();
    const bus = makeMockEventBus();

    const relay = createBridgeEventRelay({
      eventSource: source,
      runtimeEventBus: bus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });

    relay.start();
    source._simulateEvent('bridge.session.expiring', {
      expiresAt: '2026-03-26T13:00:00.000Z',
      secondsRemaining: 60,
    });

    expect(bus.emitted).toHaveLength(0);
  });

  it('stop removes all handlers', () => {
    const source = makeMockEventSource();
    const bus = makeMockEventBus();

    const relay = createBridgeEventRelay({
      eventSource: source,
      runtimeEventBus: bus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
    });

    relay.start();
    relay.stop();

    // After stop, events should not relay
    source._simulateEvent('mcp.server.connected', {
      serverId: 'srv-1',
      displayName: 'Test',
      toolCount: 1,
    });

    expect(bus.emitted).toHaveLength(0);
  });
});
