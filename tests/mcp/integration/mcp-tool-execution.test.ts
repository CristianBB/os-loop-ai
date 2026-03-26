import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createMcpRegistry } from '@/lib/mcp/registry/mcp-registry';
import { createMcpConnectionManager, type McpClient } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import { registerMcpTools } from '@/lib/mcp/bridge/mcp-tool-registrar';
import { createMcpListToolsHandler } from '@/lib/tools/handlers/runtime/mcp-list-tools';
import { createToolRegistry } from '@/lib/tools/tool-registry';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { createUnifiedPolicyEngine } from '@/lib/policy/unified-policy-engine';
import { mcpToolName } from '@/lib/mcp/bridge/mcp-tool-manifest-converter';
import {
  makeMcpId,
  makeTimestamp,
  resetMcpIdCounter,
  makeMcpDiscoveredTool,
  makeInMemoryMcpServerConfigRepo,
  makeInMemoryMcpCapabilityCacheRepo,
} from '../mcp-test-helpers';
import type { UUIDv7 } from '@/types';
import type { McpTransport } from '@/lib/mcp/connection-manager/mcp-transport-factory';

function makeMockClient(): McpClient {
  return {
    connect: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
    listTools: vi.fn().mockResolvedValue({
      tools: [
        makeMcpDiscoveredTool({ name: 'list_prs', description: 'List pull requests' }),
        makeMcpDiscoveredTool({ name: 'create_issue', description: 'Create an issue' }),
      ],
    }),
    listResources: vi.fn().mockResolvedValue({ resources: [] }),
    listPrompts: vi.fn().mockResolvedValue({ prompts: [] }),
    callTool: vi.fn().mockResolvedValue({
      content: [{ type: 'text', text: '{"items":[{"id":1,"title":"Fix bug"}]}' }],
      isError: false,
    }),
  };
}

describe('MCP Integration: connect → discover → execute → audit', () => {
  let serverConfigRepo: ReturnType<typeof makeInMemoryMcpServerConfigRepo>;
  let capabilityCacheRepo: ReturnType<typeof makeInMemoryMcpCapabilityCacheRepo>;

  beforeEach(() => {
    resetMcpIdCounter();
    serverConfigRepo = makeInMemoryMcpServerConfigRepo();
    capabilityCacheRepo = makeInMemoryMcpCapabilityCacheRepo();
  });

  it('end-to-end: connect MCP → tools registered → agent calls tool → audit event logged', async () => {
    const mockClient = makeMockClient();
    const eventBus = createRuntimeEventBus({ idGen: makeMcpId, tsGen: makeTimestamp });
    const auditEvents: unknown[] = [];
    eventBus.subscribe('mcp.tool.called', (e) => auditEvents.push(e));

    const registry = createMcpRegistry({
      serverConfigRepo,
      capabilityCacheRepo,
      idGen: makeMcpId,
      tsGen: makeTimestamp,
    });

    const connectionManager = createMcpConnectionManager({
      registry,
      capabilityCacheRepo,
      eventBus,
      resolveCredential: vi.fn().mockResolvedValue(null),
      createClient: () => mockClient,
      createTransport: () => ({
        start: vi.fn().mockResolvedValue(undefined),
        close: vi.fn().mockResolvedValue(undefined),
      } as McpTransport),
      idGen: makeMcpId,
      tsGen: makeTimestamp,
    });

    // 1. Register and connect MCP server
    const config = await registry.registerServer({
      name: 'github',
      url: 'http://localhost:3100/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    const capabilities = await connectionManager.connect(config.id);
    expect(capabilities.tools).toHaveLength(2);

    // 2. Register MCP tools into ToolRegistry
    const toolRegistry = createToolRegistry();
    registerMcpTools(toolRegistry, connectionManager, {
      eventBus,
      idGen: makeMcpId,
      tsGen: makeTimestamp,
    });

    const registeredTools = toolRegistry.list();
    expect(registeredTools).toHaveLength(2);
    expect(registeredTools.map(t => t.manifest.name).sort()).toEqual([
      'mcp_github_create_issue',
      'mcp_github_list_prs',
    ]);

    // 3. Execute MCP tool
    const listPrsTool = toolRegistry.resolveByName('mcp_github_list_prs');
    expect(listPrsTool).toBeDefined();

    const result = await listPrsTool!.handler.execute(
      { repo: 'org/repo' },
      { runId: makeMcpId(), executionId: makeMcpId() },
    );

    expect(result).toEqual({ items: [{ id: 1, title: 'Fix bug' }] });

    // 4. Verify audit event was emitted
    expect(auditEvents).toHaveLength(1);
  });

  it('policy blocks unauthorized MCP tool via unified engine', async () => {
    const eventBus = createRuntimeEventBus({ idGen: makeMcpId, tsGen: makeTimestamp });
    const policyEngine = createUnifiedPolicyEngine({
      policyConfigProvider: () => ({
        policySet: {
          id: makeMcpId(),
          documentType: 'policy_set' as const,
          memoryAcceptanceThresholds: {},
          toolApprovalRequirements: {},
          dataSensitivityClassifications: {},
          autonomyLimits: {},
          mcpServerAllowlist: { '*': ['slack'] },
          createdAt: makeTimestamp(),
          updatedAt: makeTimestamp(),
          version: 1,
        },
        agentSettings: null,
        skillOverrides: {},
      }),
      eventBus,
      idGen: makeMcpId,
      tsGen: makeTimestamp,
    });

    // GitHub is NOT in the allowlist (only slack is)
    const result = policyEngine.evaluate('tool.execute', { toolName: 'mcp_github_list_prs', userInitiated: false });
    expect(result.outcome).toBe('deny');
    expect(result.message).toContain('github');

    // Slack IS in the allowlist
    const slackResult = policyEngine.evaluate('tool.execute', { toolName: 'mcp_slack_send', userInitiated: false });
    expect(slackResult.outcome).toBe('allow');
  });

  it('mcp_list_tools returns discovered tools', async () => {
    const mockClient = makeMockClient();
    const eventBus = createRuntimeEventBus({ idGen: makeMcpId, tsGen: makeTimestamp });

    const reg = createMcpRegistry({
      serverConfigRepo,
      capabilityCacheRepo,
      idGen: makeMcpId,
      tsGen: makeTimestamp,
    });

    const cm = createMcpConnectionManager({
      registry: reg,
      capabilityCacheRepo,
      eventBus,
      resolveCredential: vi.fn().mockResolvedValue(null),
      createClient: () => mockClient,
      createTransport: () => ({
        start: vi.fn().mockResolvedValue(undefined),
        close: vi.fn().mockResolvedValue(undefined),
      } as McpTransport),
      idGen: makeMcpId,
      tsGen: makeTimestamp,
    });

    const config = await reg.registerServer({
      name: 'github',
      url: 'http://localhost:3100/mcp',
      transportType: 'streamable-http',
      enabled: true,
      headers: {},
      credentialBindingIds: [],
      reconnectPolicy: { maxRetries: 3, baseDelayMs: 1000, maxDelayMs: 30000 },
    });

    await cm.connect(config.id);

    const handler = createMcpListToolsHandler({
      listConnectedServers: () => {
        const caps = cm.getAllConnectedCapabilities();
        return [...caps.entries()].map(([id, { serverName }]) => ({
          serverId: id,
          name: serverName,
          status: cm.getStatus(id),
        }));
      },
      listToolsForServer: (serverId) => {
        const caps = cm.getCapabilities(serverId as UUIDv7);
        if (!caps) return [];
        const entry = cm.getAllConnectedCapabilities().get(serverId as UUIDv7);
        const serverName = entry?.serverName ?? serverId;
        return caps.tools.map(t => ({
          name: t.name,
          description: t.description,
          registeredAs: mcpToolName(serverName, t.name),
        }));
      },
    });

    const result = await handler.execute({}, {
      runId: makeMcpId(),
      executionId: makeMcpId(),
    }) as { servers: Array<{ name: string; tools: Array<{ registeredAs: string }> }> };

    expect(result.servers).toHaveLength(1);
    expect(result.servers[0].name).toBe('github');
    expect(result.servers[0].tools).toHaveLength(2);
    expect(result.servers[0].tools.map(t => t.registeredAs).sort()).toEqual([
      'mcp_github_create_issue',
      'mcp_github_list_prs',
    ]);
  });
});
