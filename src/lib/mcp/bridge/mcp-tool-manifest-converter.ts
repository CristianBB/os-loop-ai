import type { UUIDv7, ToolManifest, McpDiscoveredTool } from '@/types';

export function sanitizeMcpName(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .replace(/^_+/, '')
    .replace(/_+/g, '_');
}

export function mcpToolName(serverName: string, toolName: string): string {
  const sanitizedServer = sanitizeMcpName(serverName);
  const sanitizedTool = sanitizeMcpName(toolName);
  const name = `mcp_${sanitizedServer}_${sanitizedTool}`;
  // Ensure starts with letter
  return name.replace(/^[^a-z]+/, 'mcp_');
}

export function mcpToolToManifest(
  serverId: UUIDv7,
  serverName: string,
  tool: McpDiscoveredTool,
  idGen: () => UUIDv7,
): ToolManifest {
  const name = mcpToolName(serverName, tool.name);

  return {
    id: idGen(),
    name,
    description: `[MCP: ${serverName}] ${tool.description}`,
    version: '1.0.0',
    inputSchema: tool.inputSchema.type === 'object'
      ? tool.inputSchema
      : { type: 'object', properties: {}, required: [] },
    outputSchema: { type: 'object', additionalProperties: true },
    permissions: [],
    requiredBindings: [],
    networkRequirements: [],
  };
}
