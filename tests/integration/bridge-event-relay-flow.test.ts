import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createBridgeEventSource, type BridgeEventSource } from '@/lib/bridge/events/bridge-event-source';
import { createBridgeEventRelay } from '@/lib/bridge/events/bridge-event-relay';
import { createRuntimeEventBus, type RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEvent, UUIDv7, IsoDateString } from '@/types';
import type { BridgeWsEventEnvelope } from '@/lib/bridge/contracts';
import { MockWebSocket } from '../bridge/bridge-test-helpers';

let counter = 0;
const idGen = () => `evt-${++counter}` as UUIDv7;
const tsGen = () => '2026-03-26T12:00:00.000Z' as IsoDateString;

describe('Bridge Event Relay Flow Integration', () => {
  let originalWebSocket: typeof globalThis.WebSocket;
  let eventSource: BridgeEventSource;
  let bus: RuntimeEventBus;
  let events: RuntimeEvent[];
  let mockWs: MockWebSocket;

  beforeEach(() => {
    counter = 0;
    originalWebSocket = globalThis.WebSocket;

    // Capture the MockWebSocket instance
    const WsProxy = vi.fn((url: string) => {
      mockWs = new MockWebSocket(url);
      return mockWs;
    });
    // Copy static properties
    Object.assign(WsProxy, {
      CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3,
    });
    globalThis.WebSocket = WsProxy as unknown as typeof WebSocket;

    bus = createRuntimeEventBus({ idGen, tsGen });
    events = [];
    bus.subscribeAll((e) => events.push(e));

    eventSource = createBridgeEventSource({
      wsUrl: 'ws://127.0.0.1:46321/ws/v1/events?sessionToken=test-token',
    });
  });

  afterEach(() => {
    eventSource.disconnect();
    globalThis.WebSocket = originalWebSocket;
    vi.restoreAllMocks();
  });

  function startRelay() {
    const relay = createBridgeEventRelay({
      eventSource,
      runtimeEventBus: bus,
      idGen,
      tsGen,
    });
    eventSource.connect();
    mockWs.simulateOpen();
    relay.start();
    return relay;
  }

  function simulateEvent(envelope: BridgeWsEventEnvelope) {
    mockWs.simulateMessage(envelope);
  }

  it('relays mcp.server.connected to bus with mapped fields', () => {
    startRelay();

    simulateEvent({
      event: 'mcp.server.connected',
      timestamp: '2026-03-26T12:00:00.000Z',
      data: { serverId: 'srv-1', displayName: 'Test MCP', toolCount: 5 },
    });

    const mcpEvent = events.find((e) => e.type === 'mcp.server.connected');
    expect(mcpEvent).toBeDefined();
    expect(mcpEvent!.payload).toEqual({
      serverId: 'srv-1',
      serverName: 'Test MCP',
      toolCount: 5,
      resourceCount: 0,
      promptCount: 0,
    });
  });

  it('relays mcp.server.disconnected to bus', () => {
    startRelay();

    simulateEvent({
      event: 'mcp.server.disconnected',
      timestamp: '2026-03-26T12:00:00.000Z',
      data: { serverId: 'srv-1', displayName: 'Test MCP', reason: 'crashed' },
    });

    const evt = events.find((e) => e.type === 'mcp.server.disconnected');
    expect(evt).toBeDefined();
    expect(evt!.payload).toEqual({
      serverId: 'srv-1',
      serverName: 'Test MCP',
      reason: 'crashed',
    });
  });

  it('relays mcp.server.error to bus', () => {
    startRelay();

    simulateEvent({
      event: 'mcp.server.error',
      timestamp: '2026-03-26T12:00:00.000Z',
      data: { serverId: 'srv-1', displayName: 'Test MCP', error: 'timeout' },
    });

    const evt = events.find((e) => e.type === 'mcp.server.error');
    expect(evt).toBeDefined();
    expect(evt!.payload).toEqual({
      serverId: 'srv-1',
      serverName: 'Test MCP',
      error: 'timeout',
    });
  });

  it('relays awake.acquired as wake_lock.acquired', () => {
    startRelay();

    simulateEvent({
      event: 'awake.acquired',
      timestamp: '2026-03-26T12:00:00.000Z',
      data: { lockId: 'lock-1', mode: 'display', reason: 'analysis' },
    });

    const evt = events.find((e) => e.type === 'wake_lock.acquired');
    expect(evt).toBeDefined();
    expect(evt!.payload).toEqual({ runId: 'lock-1' });
  });

  it('relays awake.released as wake_lock.released', () => {
    startRelay();

    simulateEvent({
      event: 'awake.released',
      timestamp: '2026-03-26T12:00:00.000Z',
      data: { lockId: 'lock-1' },
    });

    const evt = events.find((e) => e.type === 'wake_lock.released');
    expect(evt).toBeDefined();
    expect(evt!.payload).toEqual({ runId: 'lock-1', reason: 'explicit' });
  });

  it('relays all 4 scheduler events', () => {
    const relay = startRelay();

    simulateEvent({
      event: 'scheduler.task.created',
      timestamp: '2026-03-26T12:00:00.000Z',
      data: { taskId: 't-1', schedule: '0 * * * *' },
    });

    simulateEvent({
      event: 'scheduler.task.updated',
      timestamp: '2026-03-26T12:00:00.000Z',
      data: { taskId: 't-1', changes: ['name', 'schedule'] },
    });

    simulateEvent({
      event: 'scheduler.task.deleted',
      timestamp: '2026-03-26T12:00:00.000Z',
      data: { taskId: 't-1' },
    });

    simulateEvent({
      event: 'scheduler.task.triggered',
      timestamp: '2026-03-26T12:00:00.000Z',
      data: { taskId: 't-1', runId: 'run-1', scheduledAt: '2026-03-26T12:00:00.000Z' },
    });

    const created = events.find((e) => e.type === 'scheduler.task_created');
    expect(created).toBeDefined();
    expect(created!.payload).toMatchObject({ taskId: 't-1', scheduleType: '0 * * * *', enabled: true });

    const updated = events.find((e) => e.type === 'scheduler.task_updated');
    expect(updated).toBeDefined();
    expect(updated!.payload).toMatchObject({ taskId: 't-1', changes: ['name', 'schedule'] });

    const deleted = events.find((e) => e.type === 'scheduler.task_deleted');
    expect(deleted).toBeDefined();
    expect(deleted!.payload).toMatchObject({ taskId: 't-1' });

    const triggered = events.find((e) => e.type === 'scheduler.task_triggered');
    expect(triggered).toBeDefined();
    expect(triggered!.payload).toMatchObject({ taskId: 't-1', runId: 'run-1', triggerType: 'scheduled' });

    relay.stop();
  });

  it('relays filesystem.selection.completed as one handle_opened per target', () => {
    startRelay();

    simulateEvent({
      event: 'filesystem.selection.completed',
      timestamp: '2026-03-26T12:00:00.000Z',
      data: {
        targets: [
          { id: 'f-1', kind: 'file', name: 'doc.txt' },
          { id: 'f-2', kind: 'directory', name: 'Downloads' },
        ],
      },
    });

    const handleEvents = events.filter((e) => e.type === 'filesystem.handle_opened');
    expect(handleEvents).toHaveLength(2);
    expect(handleEvents[0].payload).toMatchObject({ handleId: 'f-1', name: 'doc.txt', kind: 'file', skillId: 'bridge' });
    expect(handleEvents[1].payload).toMatchObject({ handleId: 'f-2', name: 'Downloads', kind: 'directory', skillId: 'bridge' });
  });

  it('relays filesystem.target.invalidated as handle_revoked', () => {
    startRelay();

    simulateEvent({
      event: 'filesystem.target.invalidated',
      timestamp: '2026-03-26T12:00:00.000Z',
      data: { targetId: 'f-1', reason: 'deleted' },
    });

    const evt = events.find((e) => e.type === 'filesystem.handle_revoked');
    expect(evt).toBeDefined();
    expect(evt!.payload).toEqual({ handleId: 'f-1', reason: 'deleted' });
  });

  it('does not relay bridge.ready, bridge.session.*, mcp.call.progress, or scheduler.task.failed', () => {
    startRelay();

    const nonRelayedEvents: BridgeWsEventEnvelope[] = [
      { event: 'bridge.ready', timestamp: '2026-03-26T12:00:00.000Z', data: { instanceId: 'i-1', protocolVersion: 'v1' } },
      { event: 'bridge.session.expiring', timestamp: '2026-03-26T12:00:00.000Z', data: { expiresAt: '2026-03-26T13:00:00.000Z', secondsRemaining: 300 } },
      { event: 'bridge.session.expired', timestamp: '2026-03-26T12:00:00.000Z', data: {} },
      { event: 'mcp.call.progress', timestamp: '2026-03-26T12:00:00.000Z', data: { serverId: 's1', toolName: 'greet', progress: 50, message: 'half' } },
      { event: 'scheduler.task.failed', timestamp: '2026-03-26T12:00:00.000Z', data: { taskId: 't1', error: 'crash' } },
    ];

    for (const envelope of nonRelayedEvents) {
      simulateEvent(envelope);
    }

    // Only the event source "any" handler sees these, but the relay should not forward them
    const relayedTypes = [
      'mcp.server.connected', 'mcp.server.disconnected', 'mcp.server.error',
      'wake_lock.acquired', 'wake_lock.released',
      'scheduler.task_created', 'scheduler.task_updated', 'scheduler.task_deleted', 'scheduler.task_triggered',
      'filesystem.handle_opened', 'filesystem.handle_revoked',
    ];
    for (const evt of events) {
      expect(relayedTypes).not.toContain(evt.type);
    }
    // Actually, none of the non-relayed bridge events should produce ANY runtime events
    expect(events).toHaveLength(0);
  });

  it('ignores malformed WebSocket messages without crashing', () => {
    startRelay();

    // Send non-JSON
    mockWs.simulateMessage('not json at all');

    // Send valid JSON but not an envelope
    mockWs.simulateMessage({ random: 'data' });

    // No crash, no events
    expect(events).toHaveLength(0);
  });

  it('stops relaying after relay.stop()', () => {
    const relay = startRelay();

    // First event goes through
    simulateEvent({
      event: 'mcp.server.connected',
      timestamp: '2026-03-26T12:00:00.000Z',
      data: { serverId: 'srv-1', displayName: 'Test', toolCount: 1 },
    });
    expect(events).toHaveLength(1);

    // Stop relay
    relay.stop();

    // Second event should not be relayed
    simulateEvent({
      event: 'mcp.server.connected',
      timestamp: '2026-03-26T12:00:00.000Z',
      data: { serverId: 'srv-2', displayName: 'Test2', toolCount: 2 },
    });
    expect(events).toHaveLength(1);
  });
});
