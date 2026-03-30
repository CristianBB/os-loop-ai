import { describe, it, expect, vi } from 'vitest';
import { createBridgeMcpAdapter } from '@/lib/bridge/runtime/bridge-mcp-adapter';
import type { BridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';

describe('BridgeMcpAdapter', () => {
  function makeMockClient(): BridgeHttpClient {
    return {
      getHealth: vi.fn(),
      getInfo: vi.fn(),
      getCapabilities: vi.fn(),
      listMcpServers: vi.fn(async () => ({
        servers: [
          {
            id: 'srv-1',
            displayName: 'Test Server',
            transportType: 'stdio' as const,
            endpoint: '/usr/bin/test',
            status: 'connected' as const,
            browserCompatibility: 'incompatible' as const,
            lastError: null,
          },
        ],
      })),
      createMcpServer: vi.fn(async (req) => ({
        ...req,
        status: 'configured' as const,
        lastError: null,
      })),
      updateMcpServer: vi.fn(async (_id, req) => ({
        id: _id,
        displayName: req.displayName ?? 'Test',
        transportType: 'stdio' as const,
        endpoint: '/usr/bin/test',
        status: 'configured' as const,
        browserCompatibility: 'incompatible' as const,
        lastError: null,
      })),
      deleteMcpServer: vi.fn(async () => {}),
      connectMcpServer: vi.fn(async () => {}),
      disconnectMcpServer: vi.fn(async () => {}),
      getMcpServerCapabilities: vi.fn(async () => ({
        tools: [{ name: 'test-tool', description: 'A test tool', inputSchema: {} }],
        resources: [],
        prompts: [],
      })),
      callMcpTool: vi.fn(async () => ({ ok: true as const, result: { answer: 42 } })),
      getAwakeStatus: vi.fn(),
      acquireAwake: vi.fn(),
      releaseAwake: vi.fn(),
      listSchedulerTasks: vi.fn(),
      createSchedulerTask: vi.fn(),
      getSchedulerTask: vi.fn(),
      updateSchedulerTask: vi.fn(),
      deleteSchedulerTask: vi.fn(),
      listFilesystemTargets: vi.fn(),
      selectFilesystem: vi.fn(),
      readFilesystem: vi.fn(),
      writeFilesystem: vi.fn(),
    };
  }

  it('listServers returns servers from client', async () => {
    const client = makeMockClient();
    const adapter = createBridgeMcpAdapter(client);

    const servers = await adapter.listServers();
    expect(servers).toHaveLength(1);
    expect(servers[0].id).toBe('srv-1');
    expect(servers[0].transportType).toBe('stdio');
    expect(client.listMcpServers).toHaveBeenCalled();
  });

  it('callTool routes through client', async () => {
    const client = makeMockClient();
    const adapter = createBridgeMcpAdapter(client);

    const result = await adapter.callTool({
      serverId: 'srv-1',
      toolName: 'test-tool',
      args: { input: 'hello' },
    });

    expect(result).toEqual({ ok: true, result: { answer: 42 } });
    expect(client.callMcpTool).toHaveBeenCalledWith({
      serverId: 'srv-1',
      toolName: 'test-tool',
      args: { input: 'hello' },
    });
  });

  it('getServerCapabilities returns capabilities', async () => {
    const client = makeMockClient();
    const adapter = createBridgeMcpAdapter(client);

    const caps = await adapter.getServerCapabilities('srv-1');
    expect(caps.tools).toHaveLength(1);
    expect(caps.tools[0].name).toBe('test-tool');
  });

  it('createServer delegates to client', async () => {
    const client = makeMockClient();
    const adapter = createBridgeMcpAdapter(client);

    const server = await adapter.createServer({
      id: 'srv-new',
      displayName: 'New Server',
      transportType: 'stdio',
      endpoint: '/usr/bin/new',
      browserCompatibility: 'incompatible',
    });

    expect(server.id).toBe('srv-new');
    expect(client.createMcpServer).toHaveBeenCalled();
  });

  it('connectServer delegates to client', async () => {
    const client = makeMockClient();
    const adapter = createBridgeMcpAdapter(client);

    await adapter.connectServer('srv-1');
    expect(client.connectMcpServer).toHaveBeenCalledWith('srv-1');
  });

  it('deleteServer delegates to client', async () => {
    const client = makeMockClient();
    const adapter = createBridgeMcpAdapter(client);

    await adapter.deleteServer('srv-1');
    expect(client.deleteMcpServer).toHaveBeenCalledWith('srv-1');
  });
});
