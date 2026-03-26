import { describe, it, expect, vi } from 'vitest';
import { resolveSkillMcpRequirements } from '@/lib/mcp/resolver/mcp-capability-resolver';
import type { SkillManifest, UUIDv7 } from '@/types';
import type { McpConnectionManager } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import type { McpRegistry } from '@/lib/mcp/registry/mcp-registry';
import { makeMcpDiscoveredTool } from '../mcp-test-helpers';

function makeMinimalManifest(overrides: Partial<SkillManifest> = {}): SkillManifest {
  return {
    schemaVersion: '2.0',
    capabilities: [],
    requiredBindings: [],
    permissions: [],
    inputSchema: { type: 'object', properties: {} },
    outputSchema: { type: 'object', properties: {} },
    compatibilityRequirements: [],
    oauth: [],
    llmUsage: [],
    wasm: [],
    views: [],
    tools: [],
    lifecycleHooks: [],
    sandbox: { isolation: 'standard', maxExecutionMs: 5000, maxMemoryMB: 64, allowedGlobals: [], networkRules: [] },
    ...overrides,
  };
}

function makeMockConnectionManager(
  capabilities: Map<string, { serverName: string; capabilities: { tools: ReturnType<typeof makeMcpDiscoveredTool>[]; resources: never[]; prompts: never[] } }>,
): McpConnectionManager {
  return {
    getAllConnectedCapabilities: vi.fn().mockReturnValue(capabilities),
  } as unknown as McpConnectionManager;
}

function makeMockRegistry(servers: Array<{ name: string; id: string }>): McpRegistry {
  return {
    getServerByName: vi.fn(async (name: string) => {
      const found = servers.find(s => s.name === name);
      return found ? { id: found.id, name: found.name } : undefined;
    }),
  } as unknown as McpRegistry;
}

describe('resolveSkillMcpRequirements', () => {
  it('returns satisfied when no MCP requirements', async () => {
    const manifest = makeMinimalManifest();
    const cm = makeMockConnectionManager(new Map());
    const registry = makeMockRegistry([]);

    const result = await resolveSkillMcpRequirements(manifest, cm, registry);
    expect(result.satisfied).toBe(true);
    expect(result.missingServers).toHaveLength(0);
    expect(result.missingTools).toHaveLength(0);
  });

  it('reports missing servers when required server is not connected', async () => {
    const manifest = makeMinimalManifest({
      requiredMcpServers: [{ name: 'github', description: 'GitHub MCP server' }],
    });

    const cm = makeMockConnectionManager(new Map());
    const registry = makeMockRegistry([]);

    const result = await resolveSkillMcpRequirements(manifest, cm, registry);
    expect(result.satisfied).toBe(false);
    expect(result.missingServers).toHaveLength(1);
    expect(result.missingServers[0].name).toBe('github');
  });

  it('satisfied when required server is connected', async () => {
    const serverId = '01942e8f-0001-7000-8000-000000000001' as UUIDv7;
    const manifest = makeMinimalManifest({
      requiredMcpServers: [{ name: 'github', description: 'GitHub MCP server' }],
    });

    const cm = makeMockConnectionManager(
      new Map([
        [serverId, {
          serverName: 'github',
          capabilities: { tools: [], resources: [] as never[], prompts: [] as never[] },
        }],
      ]),
    );
    const registry = makeMockRegistry([{ name: 'github', id: serverId }]);

    const result = await resolveSkillMcpRequirements(manifest, cm, registry);
    expect(result.satisfied).toBe(true);
  });

  it('reports missing tools when required tool is not found on connected server', async () => {
    const serverId = '01942e8f-0001-7000-8000-000000000001' as UUIDv7;
    const manifest = makeMinimalManifest({
      requiredMcpTools: [{ serverName: 'github', toolName: 'delete_repo', description: 'Delete repo' }],
    });

    const cm = makeMockConnectionManager(
      new Map([
        [serverId, {
          serverName: 'github',
          capabilities: {
            tools: [makeMcpDiscoveredTool({ name: 'list_prs' })],
            resources: [] as never[],
            prompts: [] as never[],
          },
        }],
      ]),
    );
    const registry = makeMockRegistry([{ name: 'github', id: serverId }]);

    const result = await resolveSkillMcpRequirements(manifest, cm, registry);
    expect(result.satisfied).toBe(false);
    expect(result.missingTools).toHaveLength(1);
    expect(result.missingTools[0].toolName).toBe('delete_repo');
  });

  it('reports available tools when found on connected server', async () => {
    const serverId = '01942e8f-0001-7000-8000-000000000001' as UUIDv7;
    const manifest = makeMinimalManifest({
      requiredMcpTools: [{ serverName: 'github', toolName: 'list_prs', description: 'List PRs' }],
    });

    const cm = makeMockConnectionManager(
      new Map([
        [serverId, {
          serverName: 'github',
          capabilities: {
            tools: [makeMcpDiscoveredTool({ name: 'list_prs' })],
            resources: [] as never[],
            prompts: [] as never[],
          },
        }],
      ]),
    );
    const registry = makeMockRegistry([{ name: 'github', id: serverId }]);

    const result = await resolveSkillMcpRequirements(manifest, cm, registry);
    expect(result.satisfied).toBe(true);
    expect(result.availableTools).toHaveLength(1);
    expect(result.availableTools[0].registeredAs).toBe('mcp_github_list_prs');
  });
});
