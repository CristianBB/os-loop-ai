import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createWakeLockRouter, type WakeLockRouterDeps } from '@/lib/capabilities/wake-lock/wake-lock-router';
import type { WakeLockManager } from '@/lib/capabilities/wake-lock/wake-lock-manager';
import type { BridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';
import type { BridgeCapabilityPreference } from '@/types/bridge';
import type { UUIDv7, IsoDateString } from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';

// --- Helpers ---

let idCounter = 0;
function makeIdGen(): () => UUIDv7 {
  return () => `01942e8f-0000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

let tsCounter = 0;
function makeTsGen(): () => IsoDateString {
  return () => `2026-03-26T12:00:${String(tsCounter++).padStart(2, '0')}.000Z` as IsoDateString;
}

const RUN_ID = '01942e8f-0000-7000-8000-000000000001' as UUIDv7;

function makeBrowserManager(overrides?: Partial<WakeLockManager>): WakeLockManager {
  return {
    acquire: vi.fn().mockResolvedValue(true),
    release: vi.fn().mockResolvedValue(undefined),
    isActive: vi.fn().mockReturnValue(false),
    activeRunId: vi.fn().mockReturnValue(null),
    dispose: vi.fn(),
    ...overrides,
  };
}

function makeBridgeClient(): BridgeHttpClient {
  return {
    acquireAwake: vi.fn().mockResolvedValue({
      active: true,
      mode: 'prevent-app-suspension',
      lockId: 'bridge-lock-001',
    }),
    releaseAwake: vi.fn().mockResolvedValue({ released: true }),
    getAwakeStatus: vi.fn().mockResolvedValue({ active: false, mode: null, lockId: null, reason: null }),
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
    listSchedulerTasks: vi.fn(),
    createSchedulerTask: vi.fn(),
    getSchedulerTask: vi.fn(),
    updateSchedulerTask: vi.fn(),
    deleteSchedulerTask: vi.fn(),
    listFilesystemTargets: vi.fn(),
    selectFilesystem: vi.fn(),
    readFilesystem: vi.fn(),
    writeFilesystem: vi.fn(),
  } as unknown as BridgeHttpClient;
}

describe('wake-lock-router', () => {
  let browserManager: WakeLockManager;
  let bridgeClient: BridgeHttpClient;
  let eventBus: RuntimeEventBus;
  let preference: BridgeCapabilityPreference;
  let bridgeAvailable: boolean;

  function createRouter(overrides?: Partial<WakeLockRouterDeps>) {
    return createWakeLockRouter({
      browserManager,
      bridgeClient,
      getBridgeAvailable: () => bridgeAvailable,
      getPreference: () => preference,
      eventBus,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
      ...overrides,
    });
  }

  beforeEach(() => {
    idCounter = 0;
    tsCounter = 0;
    browserManager = makeBrowserManager();
    bridgeClient = makeBridgeClient();
    eventBus = createRuntimeEventBus({ idGen: makeIdGen(), tsGen: makeTsGen() });
    preference = 'auto';
    bridgeAvailable = true;
  });

  describe('acquire', () => {
    it('routes to browser when preference is prefer_browser', async () => {
      preference = 'prefer_browser';
      const router = createRouter();

      const result = await router.acquire(RUN_ID);

      expect(result).toBe(true);
      expect(browserManager.acquire).toHaveBeenCalledWith(RUN_ID);
      expect(bridgeClient.acquireAwake).not.toHaveBeenCalled();
    });

    it('routes to bridge when preference is prefer_bridge and bridge is available', async () => {
      preference = 'prefer_bridge';
      const router = createRouter();

      const result = await router.acquire(RUN_ID);

      expect(result).toBe(true);
      expect(bridgeClient.acquireAwake).toHaveBeenCalled();
      expect(browserManager.acquire).not.toHaveBeenCalled();
    });

    it('falls back to browser when prefer_bridge but bridge is unavailable', async () => {
      preference = 'prefer_bridge';
      bridgeAvailable = false;
      const router = createRouter();

      const result = await router.acquire(RUN_ID);

      expect(result).toBe(true);
      expect(browserManager.acquire).toHaveBeenCalledWith(RUN_ID);
      expect(bridgeClient.acquireAwake).not.toHaveBeenCalled();
    });

    it('uses browser first in auto mode', async () => {
      preference = 'auto';
      const router = createRouter();

      const result = await router.acquire(RUN_ID);

      expect(result).toBe(true);
      expect(browserManager.acquire).toHaveBeenCalledWith(RUN_ID);
      expect(bridgeClient.acquireAwake).not.toHaveBeenCalled();
    });

    it('falls back to bridge in auto mode when browser returns false', async () => {
      preference = 'auto';
      browserManager = makeBrowserManager({ acquire: vi.fn().mockResolvedValue(false) });
      const router = createRouter();

      const result = await router.acquire(RUN_ID);

      expect(result).toBe(true);
      expect(browserManager.acquire).toHaveBeenCalledWith(RUN_ID);
      expect(bridgeClient.acquireAwake).toHaveBeenCalled();
    });

    it('returns false in auto mode when browser fails and bridge is unavailable', async () => {
      preference = 'auto';
      bridgeAvailable = false;
      browserManager = makeBrowserManager({ acquire: vi.fn().mockResolvedValue(false) });
      const router = createRouter();

      const result = await router.acquire(RUN_ID);

      expect(result).toBe(false);
    });

    it('returns false when bridge acquire fails', async () => {
      preference = 'prefer_bridge';
      (bridgeClient.acquireAwake as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('bridge error'));
      const router = createRouter();

      const result = await router.acquire(RUN_ID);

      expect(result).toBe(false);
    });
  });

  describe('release', () => {
    it('releases through browser when acquired via browser', async () => {
      preference = 'prefer_browser';
      const router = createRouter();
      await router.acquire(RUN_ID);

      await router.release(RUN_ID, 'explicit');

      expect(browserManager.release).toHaveBeenCalledWith(RUN_ID, 'explicit');
      expect(bridgeClient.releaseAwake).not.toHaveBeenCalled();
    });

    it('releases through bridge when acquired via bridge', async () => {
      preference = 'prefer_bridge';
      const router = createRouter();
      await router.acquire(RUN_ID);

      await router.release(RUN_ID, 'explicit');

      expect(bridgeClient.releaseAwake).toHaveBeenCalledWith({ lockId: 'bridge-lock-001' });
      expect(browserManager.release).not.toHaveBeenCalled();
    });

    it('does nothing when releasing a non-active run', async () => {
      const router = createRouter();
      const otherRunId = '01942e8f-0000-7000-8000-000000000099' as UUIDv7;

      await router.release(otherRunId, 'explicit');

      expect(browserManager.release).not.toHaveBeenCalled();
      expect(bridgeClient.releaseAwake).not.toHaveBeenCalled();
    });
  });

  describe('isActive and activeRunId', () => {
    it('reports active after browser acquire', async () => {
      preference = 'prefer_browser';
      const router = createRouter();
      await router.acquire(RUN_ID);

      expect(router.isActive()).toBe(true);
      expect(router.activeRunId()).toBe(RUN_ID);
    });

    it('reports active after bridge acquire', async () => {
      preference = 'prefer_bridge';
      const router = createRouter();
      await router.acquire(RUN_ID);

      expect(router.isActive()).toBe(true);
      expect(router.activeRunId()).toBe(RUN_ID);
    });

    it('reports inactive after release', async () => {
      preference = 'prefer_browser';
      const router = createRouter();
      await router.acquire(RUN_ID);
      await router.release(RUN_ID, 'explicit');

      expect(router.isActive()).toBe(false);
      expect(router.activeRunId()).toBeNull();
    });
  });

  describe('dispose', () => {
    it('disposes browser manager and releases bridge lock', async () => {
      preference = 'prefer_bridge';
      const router = createRouter();
      await router.acquire(RUN_ID);

      router.dispose();

      expect(browserManager.dispose).toHaveBeenCalled();
    });
  });
});
