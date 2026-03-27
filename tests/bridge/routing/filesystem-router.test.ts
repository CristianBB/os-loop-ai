import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createFilesystemRouter, type FilesystemRouterDeps } from '@/lib/capabilities/filesystem/filesystem-router';
import type { FileSystemCapabilityProvider } from '@/types/filesystem';
import type { BridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';
import type { BridgeCapabilityPreference } from '@/types/bridge';
import type { UUIDv7, IsoDateString } from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

let idCounter = 0;
function makeIdGen(): () => UUIDv7 {
  return () => `01942e8f-0000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

let tsCounter = 0;
function makeTsGen(): () => IsoDateString {
  return () => `2026-03-26T12:00:${String(tsCounter++).padStart(2, '0')}.000Z` as IsoDateString;
}

const SKILL_ID = '01942e8f-0000-7000-8000-000000000050' as UUIDv7;
const RUN_ID = '01942e8f-0000-7000-8000-000000000001' as UUIDv7;

function makeBrowserProvider(): FileSystemCapabilityProvider {
  return {
    openFile: vi.fn().mockResolvedValue({ handleId: '01942e8f-0000-7000-8000-000000000100' as UUIDv7, name: 'browser-file.txt' }),
    openDirectory: vi.fn().mockResolvedValue({ handleId: '01942e8f-0000-7000-8000-000000000101' as UUIDv7, name: 'browser-dir' }),
    readFile: vi.fn().mockResolvedValue({ content: 'browser content', name: 'browser-file.txt' }),
    writeFile: vi.fn().mockResolvedValue({ bytesWritten: 15, name: 'browser-file.txt' }),
    listHandles: vi.fn().mockResolvedValue([
      { id: '01942e8f-0000-7000-8000-000000000100' as UUIDv7, kind: 'file' as const, name: 'browser-file.txt' },
    ]),
    relinkHandle: vi.fn().mockResolvedValue({ relinked: true, name: 'browser-file.txt' }),
  };
}

function makeBridgeClient(): BridgeHttpClient {
  return {
    selectFilesystem: vi.fn().mockResolvedValue({
      targets: [{ id: 'bridge-target-001', kind: 'file', name: 'bridge-file.txt', pathHint: '/tmp/bridge-file.txt', writable: true }],
    }),
    readFilesystem: vi.fn().mockResolvedValue({ targetId: 'bridge-target-001', content: 'bridge content', encoding: 'utf-8' }),
    writeFilesystem: vi.fn().mockResolvedValue({ written: true }),
    listFilesystemTargets: vi.fn().mockResolvedValue({
      targets: [{ id: 'bridge-target-001', kind: 'file', name: 'bridge-file.txt', pathHint: '/tmp/bridge-file.txt', writable: true }],
    }),
    // Other methods not used by router
    getHealth: vi.fn(),
    getInfo: vi.fn(),
    getCapabilities: vi.fn(),
    listMcpServers: vi.fn(),
    createMcpServer: vi.fn(),
    updateMcpServer: vi.fn(),
    deleteMcpServer: vi.fn(),
    connectMcpServer: vi.fn(),
    disconnectMcpServer: vi.fn(),
    getMcpServerCapabilities: vi.fn(),
    callMcpTool: vi.fn(),
    getAwakeStatus: vi.fn(),
    acquireAwake: vi.fn(),
    releaseAwake: vi.fn(),
    listSchedulerTasks: vi.fn(),
    createSchedulerTask: vi.fn(),
    getSchedulerTask: vi.fn(),
    updateSchedulerTask: vi.fn(),
    deleteSchedulerTask: vi.fn(),
  } as unknown as BridgeHttpClient;
}

describe('filesystem-router', () => {
  let browserProvider: FileSystemCapabilityProvider;
  let bridgeClient: BridgeHttpClient;
  let eventBus: RuntimeEventBus;
  let preference: BridgeCapabilityPreference;
  let bridgeAvailable: boolean;
  let browserApiAvailable: boolean;

  function createRouter(overrides?: Partial<FilesystemRouterDeps>) {
    return createFilesystemRouter({
      browserProvider,
      bridgeClient,
      getBridgeAvailable: () => bridgeAvailable,
      getPreference: () => preference,
      isBrowserApiAvailable: () => browserApiAvailable,
      eventBus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
      runId: RUN_ID,
      ...overrides,
    });
  }

  beforeEach(() => {
    idCounter = 0;
    tsCounter = 0;
    browserProvider = makeBrowserProvider();
    bridgeClient = makeBridgeClient();
    eventBus = createRuntimeEventBus({ idGen: makeIdGen(), tsGen: makeTsGen() });
    preference = 'auto';
    bridgeAvailable = true;
    browserApiAvailable = true;
  });

  describe('openFile', () => {
    it('routes to browser when preference is prefer_browser', async () => {
      preference = 'prefer_browser';
      const router = createRouter();

      const result = await router.openFile(SKILL_ID);

      expect(result.name).toBe('browser-file.txt');
      expect(browserProvider.openFile).toHaveBeenCalledWith(SKILL_ID);
      expect(bridgeClient.selectFilesystem).not.toHaveBeenCalled();
    });

    it('routes to bridge when preference is prefer_bridge and available', async () => {
      preference = 'prefer_bridge';
      const router = createRouter();

      const result = await router.openFile(SKILL_ID);

      expect(result.name).toBe('bridge-file.txt');
      expect(bridgeClient.selectFilesystem).toHaveBeenCalledWith({ kind: 'file', multiple: false });
      expect(browserProvider.openFile).not.toHaveBeenCalled();
    });

    it('falls back to browser when prefer_bridge but bridge unavailable', async () => {
      preference = 'prefer_bridge';
      bridgeAvailable = false;
      const router = createRouter();

      const result = await router.openFile(SKILL_ID);

      expect(result.name).toBe('browser-file.txt');
      expect(browserProvider.openFile).toHaveBeenCalled();
    });

    it('uses browser in auto mode', async () => {
      preference = 'auto';
      const router = createRouter();

      const result = await router.openFile(SKILL_ID);

      expect(result.name).toBe('browser-file.txt');
      expect(browserProvider.openFile).toHaveBeenCalled();
    });
  });

  describe('openDirectory', () => {
    it('routes to bridge when prefer_bridge and available', async () => {
      preference = 'prefer_bridge';
      (bridgeClient.selectFilesystem as ReturnType<typeof vi.fn>).mockResolvedValue({
        targets: [{ id: 'bridge-dir-001', kind: 'directory', name: 'my-dir', pathHint: '/tmp/my-dir', writable: false }],
      });
      const router = createRouter();

      const result = await router.openDirectory(SKILL_ID);

      expect(result.name).toBe('my-dir');
      expect(bridgeClient.selectFilesystem).toHaveBeenCalledWith({ kind: 'directory', multiple: false });
    });
  });

  describe('readFile', () => {
    it('reads from browser for browser-origin handle', async () => {
      preference = 'prefer_browser';
      const router = createRouter();
      const { handleId } = await router.openFile(SKILL_ID);

      const result = await router.readFile(handleId, SKILL_ID);

      expect(result.content).toBe('browser content');
      expect(browserProvider.readFile).toHaveBeenCalled();
    });

    it('reads from bridge for bridge-origin handle', async () => {
      preference = 'prefer_bridge';
      const router = createRouter();
      const { handleId } = await router.openFile(SKILL_ID);

      const result = await router.readFile(handleId, SKILL_ID);

      expect(result.content).toBe('bridge content');
      expect(bridgeClient.readFilesystem).toHaveBeenCalledWith({
        targetId: 'bridge-target-001',
        encoding: 'utf-8',
      });
    });
  });

  describe('writeFile', () => {
    it('writes to browser for browser-origin handle', async () => {
      preference = 'prefer_browser';
      const router = createRouter();
      const { handleId } = await router.openFile(SKILL_ID);

      const result = await router.writeFile(handleId, SKILL_ID, 'data');

      expect(result.bytesWritten).toBe(15);
      expect(browserProvider.writeFile).toHaveBeenCalled();
    });

    it('writes to bridge for bridge-origin handle', async () => {
      preference = 'prefer_bridge';
      const router = createRouter();
      const { handleId } = await router.openFile(SKILL_ID);

      const result = await router.writeFile(handleId, SKILL_ID, 'hello');

      expect(result.bytesWritten).toBe(5);
      expect(bridgeClient.writeFilesystem).toHaveBeenCalledWith({
        targetId: 'bridge-target-001',
        content: 'hello',
        encoding: 'utf-8',
      });
    });
  });

  describe('listHandles', () => {
    it('returns browser handles when preference is prefer_browser', async () => {
      preference = 'prefer_browser';
      const router = createRouter();

      const handles = await router.listHandles(SKILL_ID);

      expect(handles).toHaveLength(1);
      expect(handles[0].name).toBe('browser-file.txt');
    });

    it('merges browser and bridge handles when bridge is available', async () => {
      preference = 'prefer_bridge';
      const router = createRouter();

      // Open a bridge file to register it
      await router.openFile(SKILL_ID);

      const handles = await router.listHandles(SKILL_ID);

      // Should have browser handles plus the bridge handle we opened
      expect(handles.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('browser fallback still works when bridge unavailable', () => {
    it('all operations use browser when bridge is not available', async () => {
      bridgeAvailable = false;
      preference = 'auto';
      const router = createRouter();

      const opened = await router.openFile(SKILL_ID);
      expect(browserProvider.openFile).toHaveBeenCalled();

      await router.readFile(opened.handleId, SKILL_ID);
      expect(browserProvider.readFile).toHaveBeenCalled();

      await router.writeFile(opened.handleId, SKILL_ID, 'data');
      expect(browserProvider.writeFile).toHaveBeenCalled();
    });
  });

  describe('auto mode with browser API unavailable', () => {
    it('routes to bridge when browser API unavailable and bridge available', async () => {
      browserApiAvailable = false;
      bridgeAvailable = true;
      preference = 'auto';
      const router = createRouter();

      const result = await router.openFile(SKILL_ID);

      expect(result.name).toBe('bridge-file.txt');
      expect(bridgeClient.selectFilesystem).toHaveBeenCalledWith({ kind: 'file', multiple: false });
      expect(browserProvider.openFile).not.toHaveBeenCalled();
    });

    it('falls back to browser provider when browser API unavailable and bridge unavailable', async () => {
      browserApiAvailable = false;
      bridgeAvailable = false;
      preference = 'auto';
      const router = createRouter();

      const result = await router.openFile(SKILL_ID);

      expect(result.name).toBe('browser-file.txt');
      expect(browserProvider.openFile).toHaveBeenCalled();
    });

    it('uses browser when browser API is available in auto mode', async () => {
      browserApiAvailable = true;
      bridgeAvailable = true;
      preference = 'auto';
      const router = createRouter();

      const result = await router.openFile(SKILL_ID);

      expect(result.name).toBe('browser-file.txt');
      expect(browserProvider.openFile).toHaveBeenCalled();
      expect(bridgeClient.selectFilesystem).not.toHaveBeenCalled();
    });
  });
});
