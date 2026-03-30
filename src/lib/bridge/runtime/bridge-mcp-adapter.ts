/**
 * Bridge MCP adapter — allows bridge-proxied MCP servers (stdio/custom)
 * to be used alongside browser-native MCP servers.
 */

import type { BridgeHttpClient } from '../client/bridge-http-client';
import type {
  BridgeMcpServer,
  BridgeMcpServerCreateRequest,
  BridgeMcpServerUpdateRequest,
  BridgeMcpCallRequest,
  BridgeMcpCallResponse,
  BridgeMcpServerCapabilitiesResponse,
} from '../contracts';

// --- Interface ---

export interface BridgeMcpAdapter {
  listServers(): Promise<readonly BridgeMcpServer[]>;
  createServer(req: BridgeMcpServerCreateRequest): Promise<BridgeMcpServer>;
  updateServer(serverId: string, req: BridgeMcpServerUpdateRequest): Promise<BridgeMcpServer>;
  deleteServer(serverId: string): Promise<void>;
  connectServer(serverId: string): Promise<void>;
  disconnectServer(serverId: string): Promise<void>;
  getServerCapabilities(serverId: string): Promise<BridgeMcpServerCapabilitiesResponse>;
  callTool(req: BridgeMcpCallRequest): Promise<BridgeMcpCallResponse>;
}

// --- Factory ---

export function createBridgeMcpAdapter(client: BridgeHttpClient): BridgeMcpAdapter {
  return {
    async listServers() {
      const response = await client.listMcpServers();
      return response.servers;
    },

    async createServer(req) {
      return client.createMcpServer(req);
    },

    async updateServer(serverId, req) {
      return client.updateMcpServer(serverId, req);
    },

    async deleteServer(serverId) {
      return client.deleteMcpServer(serverId);
    },

    async connectServer(serverId) {
      return client.connectMcpServer(serverId);
    },

    async disconnectServer(serverId) {
      return client.disconnectMcpServer(serverId);
    },

    async getServerCapabilities(serverId) {
      return client.getMcpServerCapabilities(serverId);
    },

    async callTool(req) {
      return client.callMcpTool(req);
    },
  };
}
