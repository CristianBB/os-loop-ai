// Core
export { createLocalMcpServer } from './core/local-mcp-server';
export type {
  LocalMcpServer,
  LocalMcpServerDeps,
  McpServerTransport,
  McpServerToolDefinition,
  McpServerToolResult,
  McpServerResourceDefinition,
  McpServerResourceResult,
  McpJsonRpcRequest,
  McpJsonRpcResponse,
  CapabilityFirewall,
  CapabilityFirewallDeps,
  FirewallDecision,
  FirewallRule,
} from './core/mcp-server-types';

// Transport
export { createMessageChannelTransport, createBroadcastChannelTransport } from './core/mcp-server-transport';

// Firewall
export { createCapabilityFirewall } from './firewall/capability-firewall';

// Tools
export { createSearchMemoryTool } from './tools/search-memory-tool';
export type { SearchMemoryToolDeps } from './tools/search-memory-tool';
export { createRunSkillTool } from './tools/run-skill-tool';
export type { RunSkillToolDeps } from './tools/run-skill-tool';
export { createGetRunStatusTool } from './tools/get-run-status-tool';
export type { GetRunStatusToolDeps } from './tools/get-run-status-tool';

// Resources
export { createRecentMemoriesResource } from './resources/recent-memories-resource';
export type { RecentMemoriesResourceDeps } from './resources/recent-memories-resource';
export { createInstalledSkillsResource } from './resources/installed-skills-resource';
export type { InstalledSkillsResourceDeps } from './resources/installed-skills-resource';
export { createActiveRunsResource } from './resources/active-runs-resource';
export type { ActiveRunsResourceDeps } from './resources/active-runs-resource';
