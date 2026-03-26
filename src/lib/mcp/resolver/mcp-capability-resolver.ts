import type { UUIDv7, SkillManifest } from '@/types';
import type { McpConnectionManager } from '../connection-manager/mcp-connection-manager';
import type { McpRegistry } from '../registry/mcp-registry';
import { mcpToolName } from '../bridge/mcp-tool-manifest-converter';

export interface McpRequirementResolution {
  satisfied: boolean;
  missingServers: Array<{ name: string; description: string }>;
  missingTools: Array<{ serverName: string; toolName: string }>;
  availableTools: Array<{ serverId: UUIDv7; toolName: string; registeredAs: string }>;
}

export async function resolveSkillMcpRequirements(
  manifest: SkillManifest,
  connectionManager: McpConnectionManager,
  registry: McpRegistry,
): Promise<McpRequirementResolution> {
  const missingServers: Array<{ name: string; description: string }> = [];
  const missingTools: Array<{ serverName: string; toolName: string }> = [];
  const availableTools: Array<{ serverId: UUIDv7; toolName: string; registeredAs: string }> = [];

  // Check required MCP servers
  const connectedCapabilities = connectionManager.getAllConnectedCapabilities();

  // Build a map of server name → serverId for connected servers
  const serverNameToId = new Map<string, UUIDv7>();
  for (const [serverId, { serverName }] of connectedCapabilities.entries()) {
    serverNameToId.set(serverName, serverId);
  }

  if (manifest.requiredMcpServers) {
    for (const req of manifest.requiredMcpServers) {
      const serverId = serverNameToId.get(req.name);
      if (!serverId) {
        // Also check if server is registered but not connected
        const registeredServer = await registry.getServerByName(req.name);
        if (!registeredServer) {
          missingServers.push({ name: req.name, description: req.description });
        } else {
          missingServers.push({
            name: req.name,
            description: `${req.description} (registered but not connected)`,
          });
        }
      }
    }
  }

  // Check required MCP tools
  if (manifest.requiredMcpTools) {
    for (const req of manifest.requiredMcpTools) {
      const serverId = serverNameToId.get(req.serverName);
      if (!serverId) {
        missingTools.push({ serverName: req.serverName, toolName: req.toolName });
        continue;
      }

      const serverCaps = connectedCapabilities.get(serverId);
      if (!serverCaps) {
        missingTools.push({ serverName: req.serverName, toolName: req.toolName });
        continue;
      }

      const foundTool = serverCaps.capabilities.tools.find(t => t.name === req.toolName);
      if (!foundTool) {
        missingTools.push({ serverName: req.serverName, toolName: req.toolName });
      } else {
        availableTools.push({
          serverId,
          toolName: req.toolName,
          registeredAs: mcpToolName(req.serverName, req.toolName),
        });
      }
    }
  }

  return {
    satisfied: missingServers.length === 0 && missingTools.length === 0,
    missingServers,
    missingTools,
    availableTools,
  };
}
