import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createLocalMcpServerStore } from '@/stores/local-mcp-server-store';
import type { LocalMcpServerStoreDeps } from '@/stores/local-mcp-server-store';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString } from '@/types';
import type { McpServerExposureConfig, McpServerExposureConfigRepository } from '@/lib/db/repositories/interfaces';

let idCounter = 0;
const idGen = () => `01942e8f-0000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const tsGen = () => '2025-03-01T00:00:00.000Z' as IsoDateString;

function makeLocalMcpServer() {
  return {
    start: vi.fn(),
    stop: vi.fn(),
    registerTool: vi.fn(),
    registerResource: vi.fn(),
  };
}

function makeExposureConfigRepo(): McpServerExposureConfigRepository {
  const store = new Map<string, McpServerExposureConfig>();
  return {
    get: vi.fn(async (id: string) => store.get(id)),
    getAll: vi.fn(async () => [...store.values()]),
    put: vi.fn(async (entity: McpServerExposureConfig) => {
      store.set(entity.id, entity);
      return entity.id;
    }),
    bulkPut: vi.fn(async (entities: McpServerExposureConfig[]) => {
      for (const e of entities) store.set(e.id, e);
      return entities.map(e => e.id);
    }),
    delete: vi.fn(async (id: string) => { store.delete(id); }),
    count: vi.fn(async () => store.size),
    clear: vi.fn(async () => { store.clear(); }),
    getActive: vi.fn(async () => [...store.values()].at(-1)),
  };
}

let eventBus: RuntimeEventBus;

beforeEach(() => {
  idCounter = 0;
  eventBus = createRuntimeEventBus({ idGen, tsGen });
});

function makeDeps(overrides?: Partial<LocalMcpServerStoreDeps>): LocalMcpServerStoreDeps {
  return {
    localMcpServer: makeLocalMcpServer(),
    exposureConfigRepo: makeExposureConfigRepo(),
    eventBus,
    idGen,
    tsGen,
    ...overrides,
  };
}

describe('LocalMcpServerStore', () => {
  it('starts and stops the server', () => {
    const localMcpServer = makeLocalMcpServer();
    const store = createLocalMcpServerStore(makeDeps({ localMcpServer }));

    expect(store.getState().running).toBe(false);

    store.getState().start();
    expect(store.getState().running).toBe(true);
    expect(localMcpServer.start).toHaveBeenCalledTimes(1);

    store.getState().stop();
    expect(store.getState().running).toBe(false);
    expect(localMcpServer.stop).toHaveBeenCalledTimes(1);
  });

  it('loads exposure config from repo', async () => {
    const exposureConfigRepo = makeExposureConfigRepo();
    await exposureConfigRepo.put({
      id: idGen(),
      allowedToolNames: ['tool-a', 'tool-b'],
      allowedResourceUris: ['resource://one'],
      updatedAt: tsGen(),
    });

    const store = createLocalMcpServerStore(makeDeps({ exposureConfigRepo }));

    await store.getState().loadExposure();

    expect(store.getState().exposedTools).toEqual(['tool-a', 'tool-b']);
    expect(store.getState().exposedResources).toEqual(['resource://one']);
    expect(store.getState().loading).toBe(false);
  });

  it('updates exposure config', async () => {
    const exposureConfigRepo = makeExposureConfigRepo();
    const store = createLocalMcpServerStore(makeDeps({ exposureConfigRepo }));

    await store.getState().updateExposure(['tool-x'], ['resource://two']);

    expect(store.getState().exposedTools).toEqual(['tool-x']);
    expect(store.getState().exposedResources).toEqual(['resource://two']);
    expect(exposureConfigRepo.put).toHaveBeenCalledTimes(1);
    expect(exposureConfigRepo.put).toHaveBeenCalledWith(
      expect.objectContaining({
        allowedToolNames: ['tool-x'],
        allowedResourceUris: ['resource://two'],
      }),
    );
  });

  it('captures tool.called events in recentRequests', () => {
    const store = createLocalMcpServerStore(makeDeps());

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'mcp-server.tool.called',
      payload: {
        toolName: 'my-tool',
        argsSanitized: { key: 'value' },
        resultSummary: 'ok',
        duration: 100,
        success: true,
        error: null,
      },
    });

    const { recentRequests } = store.getState();
    expect(recentRequests).toHaveLength(1);
    expect(recentRequests[0].type).toBe('tool_call');
    expect(recentRequests[0].name).toBe('my-tool');
    expect(recentRequests[0].success).toBe(true);
    expect(recentRequests[0].error).toBeNull();
  });
});
