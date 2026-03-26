import { describe, it, expect, beforeEach } from 'vitest';
import type {
  UUIDv7,
  IsoDateString,
} from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { createLocalMcpServerStore } from '@/stores/local-mcp-server-store';
import type { LocalMcpServerStore } from '@/stores/local-mcp-server-store';
import { createMcpServerListExposedHandler } from '@/lib/tools/handlers/runtime/mcp-server-list-exposed';
import { InMemoryRepository } from '@/lib/db/repositories/in-memory/in-memory-repository';
import type {
  McpServerExposureConfig,
  McpServerExposureConfigRepository,
} from '@/lib/db/repositories/interfaces';
import type { LocalMcpServer } from '@/lib/mcp-server/core/mcp-server-types';

// --- In-memory exposure config repo ---

class InMemoryMcpServerExposureConfigRepository
  extends InMemoryRepository<McpServerExposureConfig>
  implements McpServerExposureConfigRepository
{
  async getActive(): Promise<McpServerExposureConfig | undefined> {
    const all = [...this.store.values()];
    if (all.length === 0) return undefined;
    // Return the one with the latest updatedAt (mimicking Dexie orderBy('updatedAt').last())
    return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  }
}

// --- Mock local MCP server ---

function createMockLocalMcpServer(): LocalMcpServer {
  return {
    start() {},
    stop() {},
    registerTool() {},
    registerResource() {},
  };
}

let counter = 0;
const idGen = () => `test-${++counter}` as UUIDv7;
let tsCounter = 0;
const tsGen = () => `2026-03-26T00:00:${String(tsCounter++).padStart(2, '0')}.000Z` as IsoDateString;

describe('Local MCP Exposure Integration', () => {
  let eventBus: RuntimeEventBus;
  let exposureConfigRepo: InMemoryMcpServerExposureConfigRepository;

  beforeEach(() => {
    counter = 0;
    tsCounter = 0;
    eventBus = createRuntimeEventBus({ idGen, tsGen });
    exposureConfigRepo = new InMemoryMcpServerExposureConfigRepository();
  });

  function makeStore(): LocalMcpServerStore {
    return createLocalMcpServerStore({
      localMcpServer: createMockLocalMcpServer(),
      exposureConfigRepo,
      eventBus,
      idGen,
      tsGen,
    });
  }

  it('updateExposure persists config that a fresh store can load', async () => {
    const store1 = makeStore();

    // Update exposure with tool names and resource URIs
    await store1.getState().updateExposure(
      ['get_weather', 'search_documents', 'run_query'],
      ['weather://current', 'docs://index'],
    );

    // Verify store1 state is updated
    const state1 = store1.getState();
    expect(state1.exposedTools).toEqual(['get_weather', 'search_documents', 'run_query']);
    expect(state1.exposedResources).toEqual(['weather://current', 'docs://index']);

    // Create a fresh store from the same repo (simulating app restart)
    const store2 = makeStore();

    // Load exposure from repo
    await store2.getState().loadExposure();

    const state2 = store2.getState();
    expect(state2.exposedTools).toEqual(['get_weather', 'search_documents', 'run_query']);
    expect(state2.exposedResources).toEqual(['weather://current', 'docs://index']);
  });

  it('mcp_server_list_exposed tool returns the persisted config', async () => {
    const store = makeStore();

    // Initially no config
    const listHandler = createMcpServerListExposedHandler({ exposureConfigRepo });
    const emptyResult = (await listHandler.execute(
      {},
      { runId: 'run-1' as UUIDv7, executionId: 'exec-1' as UUIDv7, policySet: null },
    )) as Record<string, unknown>;

    expect(emptyResult.configured).toBe(false);
    expect(emptyResult.allowedToolNames).toEqual([]);
    expect(emptyResult.allowedResourceUris).toEqual([]);

    // Update exposure
    await store.getState().updateExposure(
      ['tool_a', 'tool_b'],
      ['resource://alpha'],
    );

    // Now the tool should return the config
    const result = (await listHandler.execute(
      {},
      { runId: 'run-2' as UUIDv7, executionId: 'exec-2' as UUIDv7, policySet: null },
    )) as Record<string, unknown>;

    expect(result.configured).toBe(true);
    expect(result.allowedToolNames).toEqual(['tool_a', 'tool_b']);
    expect(result.allowedResourceUris).toEqual(['resource://alpha']);
  });

  it('updating exposure overwrites the previous config', async () => {
    const store = makeStore();

    await store.getState().updateExposure(['tool_old'], ['res://old']);
    expect(store.getState().exposedTools).toEqual(['tool_old']);

    await store.getState().updateExposure(['tool_new'], ['res://new']);
    expect(store.getState().exposedTools).toEqual(['tool_new']);
    expect(store.getState().exposedResources).toEqual(['res://new']);

    // The tool handler should return the latest config
    const handler = createMcpServerListExposedHandler({ exposureConfigRepo });
    const result = (await handler.execute(
      {},
      { runId: 'run-3' as UUIDv7, executionId: 'exec-3' as UUIDv7, policySet: null },
    )) as Record<string, unknown>;

    expect(result.allowedToolNames).toEqual(['tool_new']);
    expect(result.allowedResourceUris).toEqual(['res://new']);
  });
});
