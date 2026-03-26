import { createStore } from 'zustand/vanilla';
import type { StoreApi } from 'zustand/vanilla';
import type { UUIDv7, IsoDateString } from '@/types';
import type { LocalMcpServer } from '@/lib/mcp-server/core/mcp-server-types';
import type { McpServerExposureConfigRepository } from '@/lib/db/repositories/interfaces';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

export interface LocalMcpServerRecentRequest {
  timestamp: IsoDateString;
  type: 'tool_call' | 'tool_denied' | 'resource_read' | 'resource_denied';
  name: string;
  success: boolean;
  error: string | null;
}

export interface LocalMcpServerStoreDeps {
  localMcpServer: LocalMcpServer;
  exposureConfigRepo: McpServerExposureConfigRepository;
  eventBus: RuntimeEventBus;
  idGen: () => UUIDv7;
  tsGen: () => IsoDateString;
}

export interface LocalMcpServerStoreState {
  running: boolean;
  exposedTools: string[];
  exposedResources: string[];
  recentRequests: LocalMcpServerRecentRequest[];
  loading: boolean;
  error: string | null;

  start: () => void;
  stop: () => void;
  loadExposure: () => Promise<void>;
  updateExposure: (toolNames: string[], resourceUris: string[]) => Promise<void>;
}

export type LocalMcpServerStore = StoreApi<LocalMcpServerStoreState>;

const MAX_RECENT_REQUESTS = 50;

export function createLocalMcpServerStore(deps: LocalMcpServerStoreDeps): LocalMcpServerStore {
  const store = createStore<LocalMcpServerStoreState>((set) => ({
    running: false,
    exposedTools: [],
    exposedResources: [],
    recentRequests: [],
    loading: false,
    error: null,

    start() {
      deps.localMcpServer.start();
      set({ running: true });
    },

    stop() {
      deps.localMcpServer.stop();
      set({ running: false });
    },

    async loadExposure() {
      set({ loading: true, error: null });
      try {
        const config = await deps.exposureConfigRepo.getActive();
        if (config) {
          set({
            exposedTools: config.allowedToolNames,
            exposedResources: config.allowedResourceUris,
            loading: false,
          });
        } else {
          set({ exposedTools: [], exposedResources: [], loading: false });
        }
      } catch (err) {
        set({ loading: false, error: err instanceof Error ? err.message : String(err) });
      }
    },

    async updateExposure(toolNames: string[], resourceUris: string[]) {
      set({ loading: true, error: null });
      try {
        await deps.exposureConfigRepo.put({
          id: deps.idGen(),
          allowedToolNames: toolNames,
          allowedResourceUris: resourceUris,
          updatedAt: deps.tsGen(),
        });
        set({ exposedTools: toolNames, exposedResources: resourceUris, loading: false });
      } catch (err) {
        set({ loading: false, error: err instanceof Error ? err.message : String(err) });
      }
    },
  }));

  // Subscribe to MCP server events for recent requests
  deps.eventBus.subscribe('mcp-server.tool.called', (event) => {
    const req: LocalMcpServerRecentRequest = {
      timestamp: event.timestamp,
      type: 'tool_call',
      name: event.payload.toolName,
      success: event.payload.success,
      error: event.payload.error,
    };
    const current = store.getState().recentRequests;
    store.setState({ recentRequests: [req, ...current].slice(0, MAX_RECENT_REQUESTS) });
  });

  deps.eventBus.subscribe('mcp-server.tool.denied', (event) => {
    const req: LocalMcpServerRecentRequest = {
      timestamp: event.timestamp,
      type: 'tool_denied',
      name: event.payload.toolName,
      success: false,
      error: event.payload.reason,
    };
    const current = store.getState().recentRequests;
    store.setState({ recentRequests: [req, ...current].slice(0, MAX_RECENT_REQUESTS) });
  });

  deps.eventBus.subscribe('mcp-server.resource.read', (event) => {
    const req: LocalMcpServerRecentRequest = {
      timestamp: event.timestamp,
      type: 'resource_read',
      name: event.payload.uri,
      success: true,
      error: null,
    };
    const current = store.getState().recentRequests;
    store.setState({ recentRequests: [req, ...current].slice(0, MAX_RECENT_REQUESTS) });
  });

  deps.eventBus.subscribe('mcp-server.resource.denied', (event) => {
    const req: LocalMcpServerRecentRequest = {
      timestamp: event.timestamp,
      type: 'resource_denied',
      name: event.payload.uri,
      success: false,
      error: event.payload.reason,
    };
    const current = store.getState().recentRequests;
    store.setState({ recentRequests: [req, ...current].slice(0, MAX_RECENT_REQUESTS) });
  });

  return store;
}
