import { describe, it, expect, vi } from 'vitest';
import {
  createMcpInspectServerCapabilitiesHandler,
  MCP_INSPECT_SERVER_CAPABILITIES_MANIFEST,
} from '@/lib/tools/handlers/runtime/mcp-inspect-server-capabilities';
import type { UUIDv7 } from '@/types';

const context = {
  runId: '01942e8f-0000-7000-8000-000000000099' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000098' as UUIDv7,
  policySet: null,
};

describe('mcp_inspect_server_capabilities tool', () => {
  it('has a valid manifest name', () => {
    expect(MCP_INSPECT_SERVER_CAPABILITIES_MANIFEST.name).toBe('mcp_inspect_server_capabilities');
  });

  it('returns capabilities for connected server', async () => {
    const handler = createMcpInspectServerCapabilitiesHandler({
      getServerName: vi.fn().mockReturnValue('GitHub MCP'),
      getServerStatus: vi.fn().mockReturnValue('connected'),
      getServerCapabilities: vi.fn().mockReturnValue({
        tools: [
          { name: 'create_issue', description: 'Create a GitHub issue', inputSchema: {} },
        ],
        resources: [
          { uri: 'github://repos', name: 'Repositories', mimeType: 'application/json' },
        ],
        prompts: [
          { name: 'review', description: 'Code review prompt' },
        ],
      }),
    });

    const result = (await handler.execute({ serverId: 'srv-1' }, context)) as Record<string, unknown>;

    expect(result.found).toBe(true);
    expect(result.serverName).toBe('GitHub MCP');
    expect(result.status).toBe('connected');
    expect(result.tools).toEqual([
      { name: 'create_issue', description: 'Create a GitHub issue', inputSchema: {} },
    ]);
    expect(result.resources).toEqual([
      { uri: 'github://repos', name: 'Repositories', mimeType: 'application/json' },
    ]);
    expect(result.prompts).toEqual([
      { name: 'review', description: 'Code review prompt' },
    ]);
  });

  it('returns not found when server does not exist', async () => {
    const handler = createMcpInspectServerCapabilitiesHandler({
      getServerName: vi.fn().mockReturnValue(undefined),
      getServerStatus: vi.fn(),
      getServerCapabilities: vi.fn(),
    });

    const result = (await handler.execute({ serverId: 'nonexistent' }, context)) as Record<string, unknown>;

    expect(result.found).toBe(false);
    expect(result.error).toContain('nonexistent');
  });

  it('returns empty tools when disconnected', async () => {
    const handler = createMcpInspectServerCapabilitiesHandler({
      getServerName: vi.fn().mockReturnValue('Offline Server'),
      getServerStatus: vi.fn().mockReturnValue('disconnected'),
      getServerCapabilities: vi.fn().mockReturnValue(null),
    });

    const result = (await handler.execute({ serverId: 'srv-2' }, context)) as Record<string, unknown>;

    expect(result.found).toBe(true);
    expect(result.status).toBe('disconnected');
    expect(result.tools).toEqual([]);
    expect(result.resources).toEqual([]);
    expect(result.prompts).toEqual([]);
    expect(result.error).toBe('Server is not connected');
  });
});
