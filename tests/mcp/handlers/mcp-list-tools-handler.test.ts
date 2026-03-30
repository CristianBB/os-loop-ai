import { describe, it, expect, beforeEach } from 'vitest';
import { createMcpListToolsHandler } from '@/lib/tools/handlers/runtime/mcp-list-tools';
import { makeMcpId, resetMcpIdCounter, makeTimestamp } from '../mcp-test-helpers';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';

function makeContext(): ToolExecutionContext {
  return {
    runId: makeMcpId(),
    executionId: makeMcpId(),
    policySet: null,
  };
}

describe('McpListToolsHandler', () => {
  beforeEach(() => {
    resetMcpIdCounter();
  });

  it('lists all connected servers and their tools', async () => {
    const handler = createMcpListToolsHandler({
      listConnectedServers: () => [
        { serverId: 'server-1', name: 'github', status: 'connected' },
        { serverId: 'server-2', name: 'slack', status: 'connected' },
      ],
      listToolsForServer: (serverId) => {
        if (serverId === 'server-1') {
          return [
            { name: 'list_prs', description: 'List PRs', registeredAs: 'mcp_github_list_prs' },
          ];
        }
        if (serverId === 'server-2') {
          return [
            { name: 'send_message', description: 'Send message', registeredAs: 'mcp_slack_send_message' },
          ];
        }
        return [];
      },
    });

    const result = await handler.execute({}, makeContext()) as {
      servers: Array<{ serverId: string; name: string; tools: unknown[] }>;
    };

    expect(result.servers).toHaveLength(2);
    expect(result.servers[0].name).toBe('github');
    expect(result.servers[0].tools).toHaveLength(1);
    expect(result.servers[1].name).toBe('slack');
  });

  it('filters by serverId when provided', async () => {
    const handler = createMcpListToolsHandler({
      listConnectedServers: () => [
        { serverId: 'server-1', name: 'github', status: 'connected' },
        { serverId: 'server-2', name: 'slack', status: 'connected' },
      ],
      listToolsForServer: () => [
        { name: 'tool', description: 'A tool', registeredAs: 'mcp_x_tool' },
      ],
    });

    const result = await handler.execute({ serverId: 'server-1' }, makeContext()) as {
      servers: Array<{ serverId: string; name: string }>;
    };

    expect(result.servers).toHaveLength(1);
    expect(result.servers[0].serverId).toBe('server-1');
  });

  it('returns empty when no servers connected', async () => {
    const handler = createMcpListToolsHandler({
      listConnectedServers: () => [],
      listToolsForServer: () => [],
    });

    const result = await handler.execute({}, makeContext()) as {
      servers: unknown[];
    };

    expect(result.servers).toHaveLength(0);
  });

  it('has valid manifest with mcp_list_tools name', () => {
    const handler = createMcpListToolsHandler({
      listConnectedServers: () => [],
      listToolsForServer: () => [],
    });

    expect(handler.manifest.name).toBe('mcp_list_tools');
    expect(handler.manifest.id).toBeDefined();
  });
});
