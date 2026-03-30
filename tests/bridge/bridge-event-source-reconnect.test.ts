import { describe, it, expect, vi } from 'vitest';
import { createBridgeEventSource } from '@/lib/bridge/events/bridge-event-source';

describe('BridgeEventSource — onReconnected', () => {
  it('accepts onReconnected in deps interface', () => {
    const onReconnected = vi.fn();

    const source = createBridgeEventSource({
      wsUrl: 'ws://localhost:47832/ws/v1/events',
      onReconnected,
      reconnect: { enabled: true, maxRetries: 3, baseDelayMs: 100 },
    });

    // Verify the source is created without error and has the expected interface
    expect(source.isConnected()).toBe(false);
    expect(typeof source.connect).toBe('function');
    expect(typeof source.disconnect).toBe('function');
    expect(typeof source.onEvent).toBe('function');
    expect(typeof source.onAny).toBe('function');
  });

  it('onDisconnect and onReconnected can coexist', () => {
    const onDisconnect = vi.fn();
    const onReconnected = vi.fn();

    const source = createBridgeEventSource({
      wsUrl: 'ws://localhost:47832/ws/v1/events',
      onDisconnect,
      onReconnected,
      reconnect: { enabled: true, maxRetries: 5, baseDelayMs: 50 },
    });

    expect(source.isConnected()).toBe(false);
  });
});
