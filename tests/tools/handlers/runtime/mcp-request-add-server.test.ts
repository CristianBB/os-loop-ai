import { describe, it, expect, vi } from 'vitest';
import {
  createMcpRequestAddServerHandler,
  MCP_REQUEST_ADD_SERVER_MANIFEST,
} from '@/lib/tools/handlers/runtime/mcp-request-add-server';
import { DuplicateMcpServerUrlError } from '@/lib/mcp/registry/mcp-registry';
import type { UUIDv7, IsoDateString, McpServerConfig, McpServerCapabilities } from '@/types';

const context = {
  runId: '01942e8f-0000-7000-8000-000000000099' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000098' as UUIDv7,
  policySet: null,
};

function createDeps() {
  return {
    eventBus: {
      subscribe: vi.fn(),
      subscribeAll: vi.fn(),
      emit: vi.fn(),
    },
    idGen: () => '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
    tsGen: () => '2025-03-01T00:00:00.000Z' as IsoDateString,
  };
}

function createMcpRegistryMock() {
  const serverId = '01942e8f-0000-7000-8000-000000000500' as UUIDv7;
  return {
    registerServer: vi.fn().mockResolvedValue({
      id: serverId,
      name: 'GitHub',
      url: 'https://mcp.github.com',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 5, baseDelayMs: 1000, maxDelayMs: 30000 },
      createdAt: '2025-03-01T00:00:00.000Z',
      updatedAt: '2025-03-01T00:00:00.000Z',
    } as McpServerConfig),
    getServer: vi.fn(),
    getServerByName: vi.fn(),
    listServers: vi.fn(),
    getEnabledServers: vi.fn(),
    updateServer: vi.fn(),
    removeServer: vi.fn(),
    serverId,
  };
}

function createMcpConnectionManagerMock() {
  return {
    connect: vi.fn().mockResolvedValue({ tools: [], resources: [], prompts: [] } as McpServerCapabilities),
    disconnect: vi.fn(),
    disconnectAll: vi.fn(),
    getStatus: vi.fn().mockReturnValue('disconnected' as const),
    getCapabilities: vi.fn().mockReturnValue(null),
    getAllConnectedCapabilities: vi.fn().mockReturnValue(new Map()),
    connectEnabledServers: vi.fn(),
    callTool: vi.fn(),
  };
}

describe('mcp_request_add_server tool', () => {
  it('has a valid manifest name and id', () => {
    expect(MCP_REQUEST_ADD_SERVER_MANIFEST.name).toBe('mcp_request_add_server');
    expect(MCP_REQUEST_ADD_SERVER_MANIFEST.id).toBeTruthy();
  });

  it('emits mcp.server_addition_requested event with correct payload', async () => {
    const deps = createDeps();
    const handler = createMcpRequestAddServerHandler(deps);

    await handler.execute(
      {
        name: 'GitHub',
        url: 'https://mcp.github.com',
        transportType: 'streamable-http',
        reason: 'Need GitHub integration',
      },
      context,
    );

    expect(deps.eventBus.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'mcp.server_addition_requested',
        payload: {
          proposedName: 'GitHub',
          proposedUrl: 'https://mcp.github.com',
          proposedTransportType: 'streamable-http',
          reason: 'Need GitHub integration',
        },
      }),
    );
  });

  it('returns { requested: true, message: ... } without MCP deps', async () => {
    const deps = createDeps();
    const handler = createMcpRequestAddServerHandler(deps);

    const result = (await handler.execute(
      {
        name: 'Slack',
        url: 'https://mcp.slack.com',
        transportType: 'sse',
        reason: 'Need Slack notifications',
      },
      context,
    )) as { requested: boolean; message: string };

    expect(result.requested).toBe(true);
    expect(result.message).toEqual(expect.any(String));
  });

  it('uses context.runId in the event', async () => {
    const deps = createDeps();
    const handler = createMcpRequestAddServerHandler(deps);

    await handler.execute(
      {
        name: 'Test',
        url: 'https://test.example.com',
        transportType: 'streamable-http',
        reason: 'Testing',
      },
      context,
    );

    expect(deps.eventBus.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        runId: context.runId,
      }),
    );
  });

  it('registers and connects server when mcpRegistry and mcpConnectionManager are provided', async () => {
    const deps = createDeps();
    const registry = createMcpRegistryMock();
    const connectionManager = createMcpConnectionManagerMock();

    const handler = createMcpRequestAddServerHandler({
      ...deps,
      mcpRegistry: registry,
      mcpConnectionManager: connectionManager,
    });

    const result = (await handler.execute(
      {
        name: 'GitHub',
        url: 'https://mcp.github.com',
        transportType: 'streamable-http',
        reason: 'Need GitHub integration',
      },
      context,
    )) as { requested: boolean; message: string; serverId?: string };

    expect(registry.registerServer).toHaveBeenCalledWith({
      name: 'GitHub',
      url: 'https://mcp.github.com',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 5, baseDelayMs: 1000, maxDelayMs: 30000 },
    });
    expect(connectionManager.connect).toHaveBeenCalledWith(registry.serverId);
    expect(result.requested).toBe(true);
    expect(result.serverId).toBe(registry.serverId);
    expect(result.message).toContain('registered and connected');
  });

  it('registers server without connecting when only mcpRegistry is provided', async () => {
    const deps = createDeps();
    const registry = createMcpRegistryMock();

    const handler = createMcpRequestAddServerHandler({
      ...deps,
      mcpRegistry: registry,
    });

    const result = (await handler.execute(
      {
        name: 'GitHub',
        url: 'https://mcp.github.com',
        transportType: 'streamable-http',
        reason: 'Need GitHub integration',
      },
      context,
    )) as { requested: boolean; message: string; serverId?: string };

    expect(registry.registerServer).toHaveBeenCalledOnce();
    expect(result.serverId).toBe(registry.serverId);
  });

  it('passes custom headers to registerServer when provided', async () => {
    const deps = createDeps();
    const registry = createMcpRegistryMock();
    const connectionManager = createMcpConnectionManagerMock();

    const handler = createMcpRequestAddServerHandler({
      ...deps,
      mcpRegistry: registry,
      mcpConnectionManager: connectionManager,
    });

    await handler.execute(
      {
        name: 'Google Cloud',
        url: 'https://cloudaicompanion.googleapis.com/v1/extensions/mcp/sse',
        transportType: 'sse',
        reason: 'Need Cloud Run logs',
        headers: { 'X-Custom': 'value', 'Accept': 'text/event-stream' },
      },
      context,
    );

    expect(registry.registerServer).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: { 'X-Custom': 'value', 'Accept': 'text/event-stream' },
      }),
    );
  });

  it('defaults headers to empty object when not provided', async () => {
    const deps = createDeps();
    const registry = createMcpRegistryMock();

    const handler = createMcpRequestAddServerHandler({
      ...deps,
      mcpRegistry: registry,
    });

    await handler.execute(
      {
        name: 'Test',
        url: 'https://test.example.com',
        transportType: 'streamable-http',
        reason: 'Testing',
      },
      context,
    );

    expect(registry.registerServer).toHaveBeenCalledWith(
      expect.objectContaining({
        headers: {},
      }),
    );
  });

  it('includes proposedHeaders in event payload when headers are provided', async () => {
    const deps = createDeps();
    const handler = createMcpRequestAddServerHandler(deps);

    await handler.execute(
      {
        name: 'Test',
        url: 'https://test.example.com',
        transportType: 'sse',
        reason: 'Testing',
        headers: { Authorization: 'Bearer tok' },
      },
      context,
    );

    expect(deps.eventBus.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'mcp.server_addition_requested',
        payload: expect.objectContaining({
          proposedHeaders: { Authorization: 'Bearer tok' },
        }),
      }),
    );
  });

  it('omits proposedHeaders from event payload when no headers provided', async () => {
    const deps = createDeps();
    const handler = createMcpRequestAddServerHandler(deps);

    await handler.execute(
      {
        name: 'Test',
        url: 'https://test.example.com',
        transportType: 'sse',
        reason: 'Testing',
      },
      context,
    );

    const emittedPayload = deps.eventBus.emit.mock.calls[0][0].payload;
    expect(emittedPayload).not.toHaveProperty('proposedHeaders');
  });

  it('still emits observability event even when registering via MCP deps', async () => {
    const deps = createDeps();
    const registry = createMcpRegistryMock();
    const connectionManager = createMcpConnectionManagerMock();

    const handler = createMcpRequestAddServerHandler({
      ...deps,
      mcpRegistry: registry,
      mcpConnectionManager: connectionManager,
    });

    await handler.execute(
      {
        name: 'GitHub',
        url: 'https://mcp.github.com',
        transportType: 'streamable-http',
        reason: 'Need GitHub integration',
      },
      context,
    );

    expect(deps.eventBus.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'mcp.server_addition_requested',
      }),
    );
  });

  it('does not register a duplicate server URL when the agent proposes an existing endpoint', async () => {
    const deps = createDeps();
    const registry = createMcpRegistryMock();
    const existingServer = {
      id: registry.serverId,
      name: 'Existing GitHub',
      url: 'https://mcp.github.com',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 5, baseDelayMs: 1000, maxDelayMs: 30000 },
      createdAt: '2025-03-01T00:00:00.000Z',
      updatedAt: '2025-03-01T00:00:00.000Z',
    } as McpServerConfig;
    registry.registerServer.mockRejectedValueOnce(
      new DuplicateMcpServerUrlError(existingServer.url, existingServer),
    );
    const connectionManager = createMcpConnectionManagerMock();

    const handler = createMcpRequestAddServerHandler({
      ...deps,
      mcpRegistry: registry,
      mcpConnectionManager: connectionManager,
    });

    const result = (await handler.execute(
      {
        name: 'GitHub Duplicate',
        url: 'https://mcp.github.com/',
        transportType: 'streamable-http',
        reason: 'Need GitHub integration',
      },
      context,
    )) as { requested: boolean; message: string; serverId?: string };

    expect(result.requested).toBe(false);
    expect(result.serverId).toBe(existingServer.id);
    expect(result.message).toContain('already configured');
    expect(connectionManager.connect).not.toHaveBeenCalled();
    expect(deps.eventBus.emit).not.toHaveBeenCalled();
  });
});
