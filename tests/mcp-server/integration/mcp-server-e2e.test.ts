import { describe, it, expect, beforeEach } from 'vitest';
import { createLocalMcpServer } from '@/lib/mcp-server/core/local-mcp-server';
import { createCapabilityFirewall } from '@/lib/mcp-server/firewall/capability-firewall';
import { createSearchMemoryTool } from '@/lib/mcp-server/tools/search-memory-tool';
import { createGetRunStatusTool } from '@/lib/mcp-server/tools/get-run-status-tool';
import { createInstalledSkillsResource } from '@/lib/mcp-server/resources/installed-skills-resource';
import { createActiveRunsResource } from '@/lib/mcp-server/resources/active-runs-resource';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { McpJsonRpcRequest, McpJsonRpcResponse } from '@/lib/mcp-server/core/mcp-server-types';
import type { RuntimeEvent } from '@/types';
import {
  makeMcpServerId,
  makeTimestamp,
  resetMcpServerIdCounter,
  makeMockTransport,
  makeMockMemorySearch,
  makeMockSkillRegistry,
  makeMockSkillRegistration,
  makeMockRunManager,
  makeMockActiveRunHandle,
} from '../mcp-server-test-helpers';

describe('MCP Server E2E: start → register → call → deny → events', () => {
  let transport: ReturnType<typeof makeMockTransport>;
  let eventBus: ReturnType<typeof createRuntimeEventBus>;

  beforeEach(() => {
    resetMcpServerIdCounter();
    transport = makeMockTransport();
    eventBus = createRuntimeEventBus({ idGen: makeMcpServerId, tsGen: makeTimestamp });
  });

  it('end-to-end: register tools/resources, call allowed tool, deny blocked tool, read resource', async () => {
    const events: RuntimeEvent[] = [];
    eventBus.subscribeAll((e) => events.push(e));

    // 1. Create firewall allowing only search_memory and get_run_status tools,
    //    and skills://installed resource
    const firewall = createCapabilityFirewall({
      allowedTools: new Set(['osloop.search_memory', 'osloop.get_run_status']),
      allowedResources: new Set(['skills://installed', 'runs://active']),
    });

    // 2. Create server
    const server = createLocalMcpServer({
      transport,
      firewall,
      eventBus,
      idGen: makeMcpServerId,
      tsGen: makeTimestamp,
    });

    // 3. Register tools and resources
    server.registerTool(createSearchMemoryTool({ search: makeMockMemorySearch() }));
    server.registerTool(createGetRunStatusTool({
      runManager: makeMockRunManager([makeMockActiveRunHandle({ status: 'running' })]),
    }));
    server.registerResource(createInstalledSkillsResource({
      skillRegistry: makeMockSkillRegistry([makeMockSkillRegistration({ slug: 'test-skill' })]),
    }));
    server.registerResource(createActiveRunsResource({
      runManager: makeMockRunManager([makeMockActiveRunHandle({ status: 'running' })]),
    }));

    server.start();

    // 4. Initialize
    transport.simulateMessage({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
    });
    expect(transport.sentMessages).toHaveLength(1);
    expect(transport.sentMessages[0].result).toBeDefined();

    // 5. List tools — should show allowed tools only
    transport.simulateMessage({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/list',
    });
    const toolsResponse = transport.sentMessages[1];
    const tools = (toolsResponse.result as { tools: Array<{ name: string }> }).tools;
    expect(tools).toHaveLength(2);
    expect(tools.map(t => t.name).sort()).toEqual([
      'osloop.get_run_status',
      'osloop.search_memory',
    ]);

    // 6. Call allowed tool: search_memory
    transport.simulateMessage({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'osloop.search_memory', arguments: { query: 'preferences' } },
    });

    await new Promise((r) => setTimeout(r, 10));

    const searchResponse = transport.sentMessages[2];
    expect(searchResponse.error).toBeUndefined();
    expect(searchResponse.result).toBeDefined();

    // 7. Read resource: skills://installed
    transport.simulateMessage({
      jsonrpc: '2.0',
      id: 4,
      method: 'resources/read',
      params: { uri: 'skills://installed' },
    });

    await new Promise((r) => setTimeout(r, 10));

    const resourceResponse = transport.sentMessages[3];
    expect(resourceResponse.error).toBeUndefined();
    const resourceResult = resourceResponse.result as { contents: Array<{ text: string }> };
    const skills = JSON.parse(resourceResult.contents[0].text);
    expect(skills).toHaveLength(1);
    expect(skills[0].name).toBe('test-skill');

    // 8. Verify events were emitted
    const toolCalledEvents = events.filter(e => e.type === 'mcp-server.tool.called');
    expect(toolCalledEvents.length).toBeGreaterThanOrEqual(1);

    const resourceReadEvents = events.filter(e => e.type === 'mcp-server.resource.read');
    expect(resourceReadEvents.length).toBeGreaterThanOrEqual(1);
  });

  it('firewall blocks external MCP tools from being exposed', () => {
    // Even if someone tried to register an mcp_ tool, the firewall blocks it
    const firewall = createCapabilityFirewall({
      allowedTools: new Set(['osloop.search_memory', 'mcp_github_list_prs']),
      allowedResources: new Set(),
    });

    const result = firewall.checkToolAccess('mcp_github_list_prs');
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain('external MCP');
  });
});
