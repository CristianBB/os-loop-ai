import { describe, it, expect, vi } from 'vitest';
import { createBridgeProxyTransport } from '@/lib/mcp/routing/bridge-proxy-transport';
import type { BridgeMcpAdapter } from '@/lib/bridge/runtime/bridge-mcp-adapter';

function makeMockAdapter(): BridgeMcpAdapter {
  return {
    listServers: vi.fn(),
    createServer: vi.fn(),
    updateServer: vi.fn(),
    deleteServer: vi.fn(),
    connectServer: vi.fn().mockResolvedValue(undefined),
    disconnectServer: vi.fn().mockResolvedValue(undefined),
    getServerCapabilities: vi.fn(),
    callTool: vi.fn(),
  };
}

describe('bridge-proxy-transport', () => {
  it('calls adapter.connectServer on start()', async () => {
    const adapter = makeMockAdapter();
    const transport = createBridgeProxyTransport({ adapter, serverId: 'srv-001' });

    await transport.start();

    expect(adapter.connectServer).toHaveBeenCalledWith('srv-001');
  });

  it('calls adapter.disconnectServer on close()', async () => {
    const adapter = makeMockAdapter();
    const transport = createBridgeProxyTransport({ adapter, serverId: 'srv-001' });

    await transport.close();

    expect(adapter.disconnectServer).toHaveBeenCalledWith('srv-001');
  });

  it('propagates errors from connectServer', async () => {
    const adapter = makeMockAdapter();
    (adapter.connectServer as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('bridge down'));
    const transport = createBridgeProxyTransport({ adapter, serverId: 'srv-001' });

    await expect(transport.start()).rejects.toThrow('bridge down');
  });
});
