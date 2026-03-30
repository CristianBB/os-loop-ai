/**
 * Bridge HTTP route path constants.
 *
 * All routes are rooted at /api/v1.
 */

export type HttpMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export interface RouteDefinition {
  readonly method: HttpMethod;
  readonly path: string;
}

// --- Route paths ---

export const BRIDGE_ROUTES = {
  // Unauthenticated
  HEALTH:              { method: 'GET',    path: '/api/v1/health' },
  SESSION_HANDSHAKE:   { method: 'POST',   path: '/api/v1/session/handshake' },
  SESSION_REFRESH:     { method: 'POST',   path: '/api/v1/session/refresh' },

  // Authenticated
  BRIDGE_INFO:         { method: 'GET',    path: '/api/v1/bridge/info' },
  CAPABILITIES:        { method: 'GET',    path: '/api/v1/capabilities' },

  // MCP
  MCP_SERVERS_LIST:    { method: 'GET',    path: '/api/v1/mcp/servers' },
  MCP_SERVERS_CREATE:  { method: 'POST',   path: '/api/v1/mcp/servers' },
  MCP_SERVER_UPDATE:   { method: 'PATCH',  path: '/api/v1/mcp/servers/:serverId' },
  MCP_SERVER_DELETE:   { method: 'DELETE',  path: '/api/v1/mcp/servers/:serverId' },
  MCP_SERVER_CONNECT:  { method: 'POST',   path: '/api/v1/mcp/servers/:serverId/connect' },
  MCP_SERVER_DISCONNECT: { method: 'POST', path: '/api/v1/mcp/servers/:serverId/disconnect' },
  MCP_SERVER_CAPABILITIES: { method: 'GET', path: '/api/v1/mcp/servers/:serverId/capabilities' },
  MCP_CALL:            { method: 'POST',   path: '/api/v1/mcp/call' },

  // Awake
  AWAKE_STATUS:        { method: 'GET',    path: '/api/v1/awake/status' },
  AWAKE_ACQUIRE:       { method: 'POST',   path: '/api/v1/awake/acquire' },
  AWAKE_RELEASE:       { method: 'POST',   path: '/api/v1/awake/release' },

  // Filesystem
  FILESYSTEM_TARGETS:  { method: 'GET',    path: '/api/v1/filesystem/targets' },
  FILESYSTEM_SELECT:   { method: 'POST',   path: '/api/v1/filesystem/select' },
  FILESYSTEM_READ:     { method: 'POST',   path: '/api/v1/filesystem/read' },
  FILESYSTEM_WRITE:    { method: 'POST',   path: '/api/v1/filesystem/write' },

  // System Info
  SYSTEM_INFO:              { method: 'GET',    path: '/api/v1/system/info' },

  // System Tools
  SYSTEM_TOOLS_LIST:        { method: 'GET',    path: '/api/v1/system/tools' },
  SYSTEM_TOOLS_LOCATE:      { method: 'POST',   path: '/api/v1/system/tools/locate' },
  SYSTEM_TOOLS_INSTALL:     { method: 'POST',   path: '/api/v1/system/tools/install' },
  SYSTEM_TOOLS_RECIPES:     { method: 'GET',    path: '/api/v1/system/tools/recipes' },
  SYSTEM_TOOLS_RECIPES_RESOLVE: { method: 'POST', path: '/api/v1/system/tools/recipes/resolve' },

  // System Commands
  SYSTEM_COMMANDS_EXECUTE:  { method: 'POST',   path: '/api/v1/system/commands/execute' },
  SYSTEM_COMMANDS_RUNS:     { method: 'GET',    path: '/api/v1/system/commands/runs' },
  SYSTEM_COMMAND_RUN:       { method: 'GET',    path: '/api/v1/system/commands/runs/:runId' },
  SYSTEM_COMMAND_TERMINATE: { method: 'POST',   path: '/api/v1/system/commands/runs/:runId/terminate' },

  // Command Permissions
  SYSTEM_PERMISSIONS_COMMANDS:       { method: 'GET',    path: '/api/v1/system/permissions/commands' },
  SYSTEM_PERMISSIONS_COMMAND:        { method: 'GET',    path: '/api/v1/system/permissions/commands/:ruleId' },
  SYSTEM_PERMISSIONS_COMMAND_DELETE: { method: 'DELETE',  path: '/api/v1/system/permissions/commands/:ruleId' },
  SYSTEM_PERMISSIONS_PROMPT_RESOLVE: { method: 'POST',   path: '/api/v1/system/permissions/prompts/:requestId/resolve' },

  // System Jobs
  SYSTEM_JOBS_LIST:                  { method: 'GET',    path: '/api/v1/system/jobs' },
  SYSTEM_JOB_DETAIL:                 { method: 'GET',    path: '/api/v1/system/jobs/:jobId' },

  // Bridge Runtime
  BRIDGE_RUNTIME:                    { method: 'GET',    path: '/api/v1/bridge/runtime' },
} as const satisfies Record<string, RouteDefinition>;

export type BridgeRouteName = keyof typeof BRIDGE_ROUTES;

/**
 * Resolve a route path by replacing :param placeholders with actual values.
 */
export function resolveRoutePath(
  route: RouteDefinition,
  params?: Record<string, string>,
): string {
  let resolved = route.path;
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      resolved = resolved.replace(`:${key}`, encodeURIComponent(value));
    }
  }
  return resolved;
}
