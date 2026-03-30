import { describe, it, expect, beforeEach, vi } from 'vitest';
import { mcpToolName, mcpToolToManifest, sanitizeMcpName } from '@/lib/mcp/bridge/mcp-tool-manifest-converter';
import { createMcpToolHandler } from '@/lib/mcp/bridge/mcp-tool-handler-factory';
import { registerMcpTools } from '@/lib/mcp/bridge/mcp-tool-registrar';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import {
  makeMcpId,
  makeTimestamp,
  resetMcpIdCounter,
  makeMcpDiscoveredTool,
} from '../mcp-test-helpers';
import type { UUIDv7 } from '@/types';
import type { McpConnectionManager } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';

function makeContext(): ToolExecutionContext {
  return {
    runId: makeMcpId(),
    executionId: makeMcpId(),
    policySet: null,
  };
}

describe('sanitizeMcpName', () => {
  it('lowercases and replaces non-alphanumeric characters', () => {
    expect(sanitizeMcpName('GitHub-Server')).toBe('github_server');
  });

  it('strips leading underscores', () => {
    expect(sanitizeMcpName('_hidden')).toBe('hidden');
  });

  it('collapses multiple underscores', () => {
    expect(sanitizeMcpName('a--b__c')).toBe('a_b_c');
  });
});

describe('mcpToolName', () => {
  it('produces valid tool names with mcp_ prefix', () => {
    expect(mcpToolName('github', 'list_prs')).toBe('mcp_github_list_prs');
  });

  it('sanitizes special characters in server and tool names', () => {
    expect(mcpToolName('My-Server', 'Get Items!')).toBe('mcp_my_server_get_items_');
  });
});

describe('mcpToolToManifest', () => {
  beforeEach(() => {
    resetMcpIdCounter();
  });

  it('converts MCP tool to ToolManifest', () => {
    const tool = makeMcpDiscoveredTool({
      name: 'list_prs',
      description: 'Lists pull requests',
    });

    const manifest = mcpToolToManifest(
      makeMcpId(),
      'github',
      tool,
      makeMcpId,
    );

    expect(manifest.name).toBe('mcp_github_list_prs');
    expect(manifest.description).toBe('[MCP: github] Lists pull requests');
    expect(manifest.version).toBe('1.0.0');
    expect(manifest.permissions).toEqual([]);
    expect(manifest.requiredBindings).toEqual([]);
    expect(manifest.networkRequirements).toEqual([]);
  });

  it('maps inputSchema from MCP tool directly', () => {
    const tool = makeMcpDiscoveredTool({
      inputSchema: {
        type: 'object',
        properties: { repo: { type: 'string' } },
        required: ['repo'],
      },
    });

    const manifest = mcpToolToManifest(makeMcpId(), 'github', tool, makeMcpId);
    expect(manifest.inputSchema).toEqual({
      type: 'object',
      properties: { repo: { type: 'string' } },
      required: ['repo'],
    });
  });

  it('provides permissive outputSchema', () => {
    const tool = makeMcpDiscoveredTool();
    const manifest = mcpToolToManifest(makeMcpId(), 'github', tool, makeMcpId);
    expect(manifest.outputSchema).toEqual({ type: 'object', additionalProperties: true });
  });
});

describe('createMcpToolHandler', () => {
  beforeEach(() => {
    resetMcpIdCounter();
  });

  it('execute delegates to connectionManager.callTool', async () => {
    const mockConnectionManager = {
      callTool: vi.fn().mockResolvedValue({ items: ['a', 'b'] }),
    } as unknown as McpConnectionManager;

    const eventBus = createRuntimeEventBus({ idGen: makeMcpId, tsGen: makeTimestamp });
    const tool = makeMcpDiscoveredTool({ name: 'list_prs' });
    const serverId = makeMcpId();

    const handler = createMcpToolHandler(
      { connectionManager: mockConnectionManager, eventBus, idGen: makeMcpId, tsGen: makeTimestamp },
      serverId,
      'github',
      tool,
    );

    const result = await handler.execute({ filter: 'open' }, makeContext());
    expect(result).toEqual({ items: ['a', 'b'] });
    expect(mockConnectionManager.callTool).toHaveBeenCalledWith(serverId, 'list_prs', { filter: 'open' });
  });

  it('emits mcp.tool.called event on success', async () => {
    const mockConnectionManager = {
      callTool: vi.fn().mockResolvedValue({ ok: true }),
    } as unknown as McpConnectionManager;

    const eventBus = createRuntimeEventBus({ idGen: makeMcpId, tsGen: makeTimestamp });
    const events: unknown[] = [];
    eventBus.subscribe('mcp.tool.called', (e) => events.push(e));

    const handler = createMcpToolHandler(
      { connectionManager: mockConnectionManager, eventBus, idGen: makeMcpId, tsGen: makeTimestamp },
      makeMcpId(),
      'github',
      makeMcpDiscoveredTool(),
    );

    await handler.execute({}, makeContext());
    expect(events).toHaveLength(1);
  });

  it('emits mcp.tool.called event on failure', async () => {
    const mockConnectionManager = {
      callTool: vi.fn().mockRejectedValue(new Error('MCP tool error: Not found')),
    } as unknown as McpConnectionManager;

    const eventBus = createRuntimeEventBus({ idGen: makeMcpId, tsGen: makeTimestamp });
    const events: unknown[] = [];
    eventBus.subscribe('mcp.tool.called', (e) => events.push(e));

    const handler = createMcpToolHandler(
      { connectionManager: mockConnectionManager, eventBus, idGen: makeMcpId, tsGen: makeTimestamp },
      makeMcpId(),
      'github',
      makeMcpDiscoveredTool(),
    );

    await expect(handler.execute({}, makeContext())).rejects.toThrow();
    expect(events).toHaveLength(1);
  });
});

describe('registerMcpTools', () => {
  beforeEach(() => {
    resetMcpIdCounter();
  });

  it('registers all MCP tools from connected servers into ToolRegistry', () => {
    const serverId = makeMcpId();
    const mockConnectionManager = {
      getAllConnectedCapabilities: vi.fn().mockReturnValue(
        new Map([
          [serverId, {
            serverName: 'github',
            capabilities: {
              tools: [
                makeMcpDiscoveredTool({ name: 'list_prs', description: 'List PRs' }),
                makeMcpDiscoveredTool({ name: 'create_issue', description: 'Create issue' }),
              ],
              resources: [],
              prompts: [],
            },
          }],
        ]),
      ),
      callTool: vi.fn(),
    } as unknown as McpConnectionManager;

    const toolRegistry = createToolRegistry();
    const eventBus = createRuntimeEventBus({ idGen: makeMcpId, tsGen: makeTimestamp });

    registerMcpTools(toolRegistry, mockConnectionManager, {
      eventBus,
      idGen: makeMcpId,
      tsGen: makeTimestamp,
    });

    const tools = toolRegistry.list();
    expect(tools).toHaveLength(2);
    expect(tools.map(t => t.manifest.name).sort()).toEqual([
      'mcp_github_create_issue',
      'mcp_github_list_prs',
    ]);
  });

  it('registers tools from multiple servers without name collisions', () => {
    const serverId1 = makeMcpId();
    const serverId2 = makeMcpId();
    const mockConnectionManager = {
      getAllConnectedCapabilities: vi.fn().mockReturnValue(
        new Map([
          [serverId1, {
            serverName: 'github',
            capabilities: {
              tools: [makeMcpDiscoveredTool({ name: 'search', description: 'Search GitHub' })],
              resources: [],
              prompts: [],
            },
          }],
          [serverId2, {
            serverName: 'slack',
            capabilities: {
              tools: [makeMcpDiscoveredTool({ name: 'search', description: 'Search Slack' })],
              resources: [],
              prompts: [],
            },
          }],
        ]),
      ),
      callTool: vi.fn(),
    } as unknown as McpConnectionManager;

    const toolRegistry = createToolRegistry();
    const eventBus = createRuntimeEventBus({ idGen: makeMcpId, tsGen: makeTimestamp });

    registerMcpTools(toolRegistry, mockConnectionManager, {
      eventBus,
      idGen: makeMcpId,
      tsGen: makeTimestamp,
    });

    const tools = toolRegistry.list();
    expect(tools).toHaveLength(2);
    expect(tools.map(t => t.manifest.name).sort()).toEqual([
      'mcp_github_search',
      'mcp_slack_search',
    ]);
  });
});
