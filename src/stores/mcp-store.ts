import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type {
  UUIDv7,
  IsoDateString,
  McpServerConfig,
  McpServerConnectionStatus,
  McpServerCapabilities,
} from '@/types';
import type { McpRegistry } from '@/lib/mcp/registry/mcp-registry';
import type { McpConnectionManager } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import type { McpServerConfigInput } from '@/lib/mcp/registry/mcp-registry';

export interface McpStoreDeps {
  registry: McpRegistry;
  connectionManager: McpConnectionManager;
}

export interface McpStoreState {
  servers: McpServerConfig[];
  connectionStatuses: Record<string, McpServerConnectionStatus>;
  serverCapabilities: Record<string, McpServerCapabilities | null>;
  loading: boolean;
  error: string | null;

  loadServers: () => Promise<void>;
  addServer: (input: McpServerConfigInput) => Promise<McpServerConfig>;
  removeServer: (id: UUIDv7) => Promise<void>;
  updateServer: (id: UUIDv7, updates: Partial<McpServerConfigInput>) => Promise<void>;
  connectServer: (id: UUIDv7) => Promise<void>;
  disconnectServer: (id: UUIDv7) => Promise<void>;
  refreshStatuses: () => void;
}

export type McpStore = StoreApi<McpStoreState>;

export function createMcpStore(deps: McpStoreDeps): McpStore {
  return createStore<McpStoreState>((set, get) => ({
    servers: [],
    connectionStatuses: {},
    serverCapabilities: {},
    loading: false,
    error: null,

    async loadServers() {
      set({ loading: true, error: null });
      try {
        const servers = await deps.registry.listServers();
        const statuses: Record<string, McpServerConnectionStatus> = {};
        const caps: Record<string, McpServerCapabilities | null> = {};
        for (const server of servers) {
          statuses[server.id] = deps.connectionManager.getStatus(server.id);
          caps[server.id] = deps.connectionManager.getCapabilities(server.id);
        }
        set({ servers, connectionStatuses: statuses, serverCapabilities: caps, loading: false });
      } catch (err) {
        set({ loading: false, error: err instanceof Error ? err.message : String(err) });
      }
    },

    async addServer(input) {
      const config = await deps.registry.registerServer(input);
      const { servers, connectionStatuses, serverCapabilities } = get();
      set({
        servers: [...servers, config],
        connectionStatuses: { ...connectionStatuses, [config.id]: 'disconnected' },
        serverCapabilities: { ...serverCapabilities, [config.id]: null },
      });
      return config;
    },

    async removeServer(id) {
      try {
        await deps.connectionManager.disconnect(id);
      } catch { /* may not be connected */ }
      await deps.registry.removeServer(id);
      const { servers, connectionStatuses, serverCapabilities } = get();
      const newStatuses = { ...connectionStatuses };
      delete newStatuses[id];
      const newCaps = { ...serverCapabilities };
      delete newCaps[id];
      set({
        servers: servers.filter(s => s.id !== id),
        connectionStatuses: newStatuses,
        serverCapabilities: newCaps,
      });
    },

    async updateServer(id, updates) {
      const updated = await deps.registry.updateServer(id, updates);
      const { servers } = get();
      set({ servers: servers.map(s => s.id === id ? updated : s) });
    },

    async connectServer(id) {
      set(s => ({
        connectionStatuses: { ...s.connectionStatuses, [id]: 'connecting' },
      }));
      try {
        const capabilities = await deps.connectionManager.connect(id);
        set(s => ({
          connectionStatuses: { ...s.connectionStatuses, [id]: 'connected' },
          serverCapabilities: { ...s.serverCapabilities, [id]: capabilities },
        }));
      } catch (err) {
        set(s => ({
          connectionStatuses: { ...s.connectionStatuses, [id]: 'error' },
          error: err instanceof Error ? err.message : String(err),
        }));
      }
    },

    async disconnectServer(id) {
      await deps.connectionManager.disconnect(id);
      set(s => ({
        connectionStatuses: { ...s.connectionStatuses, [id]: 'disconnected' },
        serverCapabilities: { ...s.serverCapabilities, [id]: null },
      }));
    },

    refreshStatuses() {
      const { servers } = get();
      const statuses: Record<string, McpServerConnectionStatus> = {};
      const caps: Record<string, McpServerCapabilities | null> = {};
      for (const server of servers) {
        statuses[server.id] = deps.connectionManager.getStatus(server.id);
        caps[server.id] = deps.connectionManager.getCapabilities(server.id);
      }
      set({ connectionStatuses: statuses, serverCapabilities: caps });
    },
  }));
}
