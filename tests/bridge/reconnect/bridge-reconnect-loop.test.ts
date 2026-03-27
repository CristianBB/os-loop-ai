import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createReconnectLoop } from '@/lib/bridge/reconnect/bridge-reconnect-loop';
import { makeBridgeHealthResponse } from '../bridge-test-helpers';

describe('createReconnectLoop', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('uses ensure-server before health and handshake on the configured port', async () => {
    const calls: string[] = [];

    const stop = createReconnectLoop({
      checkBridgeHealth: vi.fn(async (port: number) => {
        calls.push(`health:${port}`);
        return {
          port,
          health: makeBridgeHealthResponse({ discoveryPort: port }),
          protocolMatch: true,
        };
      }),
      getConfiguredPort: () => 49001,
      ensureServer: () => {
        calls.push('ensure-server');
      },
      onHealthy: async () => {
        calls.push('handshake');
      },
      onTick: () => {
        calls.push('tick');
      },
      isConnected: () => false,
      shouldReconnect: () => true,
    });

    await Promise.resolve();
    expect(calls).toEqual(['tick', 'ensure-server']);

    await vi.advanceTimersByTimeAsync(2_000);
    expect(calls).toEqual(['tick', 'ensure-server', 'health:49001', 'handshake']);

    stop();
  });

  it('stops retrying once reconnect becomes ineligible', async () => {
    let reconnectEnabled = true;
    const ensureServer = vi.fn();
    const checkBridgeHealth = vi.fn(async () => null);

    const stop = createReconnectLoop({
      checkBridgeHealth,
      getConfiguredPort: () => 47832,
      ensureServer,
      onHealthy: vi.fn(async () => undefined),
      onTick: vi.fn(),
      isConnected: () => false,
      shouldReconnect: () => reconnectEnabled,
    });

    await Promise.resolve();
    expect(ensureServer).toHaveBeenCalledTimes(1);

    ensureServer.mockClear();
    checkBridgeHealth.mockClear();
    reconnectEnabled = false;

    await vi.advanceTimersByTimeAsync(20_000);

    expect(ensureServer).not.toHaveBeenCalled();
    expect(checkBridgeHealth).not.toHaveBeenCalled();

    stop();
  });
});
