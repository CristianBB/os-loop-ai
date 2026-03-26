import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createBridgeEventSource } from '@/lib/bridge/events/bridge-event-source';
import { MockWebSocket } from '../bridge-test-helpers';
import type { BridgeWsEventEnvelope } from '@/lib/bridge/contracts';

describe('BridgeEventSource', () => {
  let mockWsInstance: MockWebSocket;

  beforeEach(() => {
    vi.useFakeTimers();
    // Stub global WebSocket
    vi.stubGlobal('WebSocket', class extends MockWebSocket {
      constructor(url: string) {
        super(url);
        mockWsInstance = this;
        // Auto-open after microtask
        queueMicrotask(() => this.simulateOpen());
      }
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('connects with correct URL', () => {
    const source = createBridgeEventSource({
      wsUrl: 'ws://127.0.0.1:46321/ws/v1/events?sessionToken=tok-abc',
    });

    source.connect();
    expect(mockWsInstance.url).toBe('ws://127.0.0.1:46321/ws/v1/events?sessionToken=tok-abc');
  });

  it('reports connected after open', async () => {
    const source = createBridgeEventSource({
      wsUrl: 'ws://127.0.0.1:46321/ws/v1/events?sessionToken=tok-abc',
    });

    source.connect();
    // Wait for microtask (auto-open)
    await vi.advanceTimersByTimeAsync(0);
    expect(source.isConnected()).toBe(true);
  });

  it('dispatches typed events to registered handlers', async () => {
    const source = createBridgeEventSource({
      wsUrl: 'ws://127.0.0.1:46321/ws/v1/events?sessionToken=tok-abc',
    });

    const handler = vi.fn();
    source.onEvent('bridge.ready', handler);

    source.connect();
    await vi.advanceTimersByTimeAsync(0);

    mockWsInstance.simulateMessage({
      event: 'bridge.ready',
      timestamp: '2026-03-26T12:00:00.000Z',
      data: { instanceId: 'inst-1', protocolVersion: 'osloop.bridge.v1' },
    });

    expect(handler).toHaveBeenCalledWith(
      { instanceId: 'inst-1', protocolVersion: 'osloop.bridge.v1' },
      '2026-03-26T12:00:00.000Z',
    );
  });

  it('dispatches to onAny handler', async () => {
    const source = createBridgeEventSource({
      wsUrl: 'ws://127.0.0.1:46321/ws/v1/events?sessionToken=tok-abc',
    });

    const handler = vi.fn();
    source.onAny(handler);

    source.connect();
    await vi.advanceTimersByTimeAsync(0);

    const envelope: BridgeWsEventEnvelope<'mcp.server.connected'> = {
      event: 'mcp.server.connected',
      timestamp: '2026-03-26T12:00:00.000Z',
      data: { serverId: 'srv-1', displayName: 'Test', toolCount: 3 },
    };
    mockWsInstance.simulateMessage(envelope);

    expect(handler).toHaveBeenCalledWith(envelope);
  });

  it('unsubscribe removes handler', async () => {
    const source = createBridgeEventSource({
      wsUrl: 'ws://127.0.0.1:46321/ws/v1/events?sessionToken=tok-abc',
    });

    const handler = vi.fn();
    const unsub = source.onEvent('bridge.ready', handler);
    unsub();

    source.connect();
    await vi.advanceTimersByTimeAsync(0);

    mockWsInstance.simulateMessage({
      event: 'bridge.ready',
      timestamp: '2026-03-26T12:00:00.000Z',
      data: { instanceId: 'inst-1', protocolVersion: 'osloop.bridge.v1' },
    });

    expect(handler).not.toHaveBeenCalled();
  });

  it('reconnects on unexpected close', async () => {
    let wsCount = 0;
    vi.stubGlobal('WebSocket', class extends MockWebSocket {
      constructor(url: string) {
        super(url);
        wsCount++;
        mockWsInstance = this;
        queueMicrotask(() => this.simulateOpen());
      }
    });

    const source = createBridgeEventSource({
      wsUrl: 'ws://127.0.0.1:46321/ws/v1/events?sessionToken=tok-abc',
      reconnect: { enabled: true, maxRetries: 3, baseDelayMs: 100 },
    });

    source.connect();
    await vi.advanceTimersByTimeAsync(0);
    expect(wsCount).toBe(1);

    // Simulate unexpected close
    mockWsInstance.simulateClose(1006, 'abnormal');

    // Advance past first reconnect delay (100ms)
    await vi.advanceTimersByTimeAsync(150);
    expect(wsCount).toBe(2);
  });

  it('stops reconnecting after max retries', async () => {
    let wsCount = 0;
    vi.stubGlobal('WebSocket', class extends MockWebSocket {
      constructor(url: string) {
        super(url);
        wsCount++;
        mockWsInstance = this;
        // Close without ever opening (simulate connection failure)
        queueMicrotask(() => this.simulateClose(1006, 'abnormal'));
      }
    });

    const source = createBridgeEventSource({
      wsUrl: 'ws://127.0.0.1:46321/ws/v1/events?sessionToken=tok-abc',
      reconnect: { enabled: true, maxRetries: 2, baseDelayMs: 50 },
    });

    source.connect();
    await vi.advanceTimersByTimeAsync(0); // Process initial close

    // Retry 1: delay = 50ms
    await vi.advanceTimersByTimeAsync(60);
    await vi.advanceTimersByTimeAsync(0); // Process close

    // Retry 2: delay = 100ms
    await vi.advanceTimersByTimeAsync(110);
    await vi.advanceTimersByTimeAsync(0); // Process close

    // No more retries
    await vi.advanceTimersByTimeAsync(500);

    // 1 initial + 2 retries = 3
    expect(wsCount).toBe(3);
  });

  it('disconnect cleans up and prevents reconnect', async () => {
    const source = createBridgeEventSource({
      wsUrl: 'ws://127.0.0.1:46321/ws/v1/events?sessionToken=tok-abc',
      reconnect: { enabled: true, maxRetries: 5, baseDelayMs: 50 },
    });

    source.connect();
    await vi.advanceTimersByTimeAsync(0);
    expect(source.isConnected()).toBe(true);

    source.disconnect();
    expect(source.isConnected()).toBe(false);

    // No reconnects after disconnect
    await vi.advanceTimersByTimeAsync(1000);
    // If it reconnected, isConnected would be true
    expect(source.isConnected()).toBe(false);
  });

  it('calls onDisconnect callback on close', async () => {
    const onDisconnect = vi.fn();
    const source = createBridgeEventSource({
      wsUrl: 'ws://127.0.0.1:46321/ws/v1/events?sessionToken=tok-abc',
      onDisconnect,
    });

    source.connect();
    await vi.advanceTimersByTimeAsync(0);

    mockWsInstance.simulateClose(1000, 'normal');
    expect(onDisconnect).toHaveBeenCalledWith('normal');
  });

  it('ignores malformed messages', async () => {
    const source = createBridgeEventSource({
      wsUrl: 'ws://127.0.0.1:46321/ws/v1/events?sessionToken=tok-abc',
    });

    const handler = vi.fn();
    source.onAny(handler);

    source.connect();
    await vi.advanceTimersByTimeAsync(0);

    // Send raw non-JSON
    if (mockWsInstance.onmessage) {
      mockWsInstance.onmessage(new MessageEvent('message', { data: 'not-json' }));
    }

    expect(handler).not.toHaveBeenCalled();
  });
});
