import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createSchedulerRouter, type SchedulerRouterDeps, type SchedulerRouterBrowserDeps } from '@/lib/scheduler/routing/scheduler-router';
import type { BridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';
import type { BridgeCapabilityPreference } from '@/types/bridge';
import type { ScheduledTask, UUIDv7, IsoDateString } from '@/types';

let idCounter = 0;
function makeIdGen(): () => UUIDv7 {
  return () => `01942e8f-0000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
}

function makeTsGen(): () => IsoDateString {
  let c = 0;
  return () => `2026-03-26T12:00:${String(c++).padStart(2, '0')}.000Z` as IsoDateString;
}

function makeTask(id: string, name: string): ScheduledTask {
  const now = '2026-03-26T12:00:00.000Z' as IsoDateString;
  return {
    id: id as UUIDv7,
    name,
    description: `${name} description`,
    schedule: { type: 'cron', intervalMs: null, cronExpression: '*/5 * * * *', scheduledAt: null },
    enabled: true,
    lastRunId: null,
    nextRunAt: null,
    missedRunPolicy: 'skip',
    retryPolicy: null,
    executionMode: 'local',
    createdAt: now,
    updatedAt: now,
  };
}

function makeBrowserScheduler(tasks: ScheduledTask[] = []): SchedulerRouterBrowserDeps {
  const store = new Map<string, ScheduledTask>(tasks.map(t => [t.id, t]));
  return {
    createTask: vi.fn(async (task: ScheduledTask) => { store.set(task.id, task); }),
    updateTask: vi.fn(async (id: UUIDv7, patch: Partial<ScheduledTask>) => {
      const existing = store.get(id);
      if (existing) store.set(id, { ...existing, ...patch });
    }),
    deleteTask: vi.fn(async (id: UUIDv7) => { store.delete(id); }),
    listTasks: vi.fn(async () => [...store.values()]),
    getTask: vi.fn(async (id: UUIDv7) => store.get(id)),
  };
}

function makeBridgeClient(): BridgeHttpClient {
  return {
    listSchedulerTasks: vi.fn().mockResolvedValue({
      tasks: [
        { id: 'bridge-task-001', schedule: '0 * * * *', enabled: true, lastRunAt: null, nextRunAt: null, metadata: { name: 'bridge-cleanup' } },
      ],
    }),
    createSchedulerTask: vi.fn().mockResolvedValue({
      id: 'new-bridge-task', schedule: '*/5 * * * *', enabled: true, lastRunAt: null, nextRunAt: null, metadata: {},
    }),
    getSchedulerTask: vi.fn().mockResolvedValue({
      id: 'bridge-task-001', schedule: '0 * * * *', enabled: true, lastRunAt: null, nextRunAt: null, metadata: { name: 'bridge-cleanup' },
    }),
    updateSchedulerTask: vi.fn().mockResolvedValue({
      id: 'bridge-task-001', schedule: '0 * * * *', enabled: false, lastRunAt: null, nextRunAt: null, metadata: {},
    }),
    deleteSchedulerTask: vi.fn().mockResolvedValue(undefined),
    // Other methods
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
    listFilesystemTargets: vi.fn(),
    selectFilesystem: vi.fn(),
    readFilesystem: vi.fn(),
    writeFilesystem: vi.fn(),
  } as unknown as BridgeHttpClient;
}

describe('scheduler-router', () => {
  let browser: SchedulerRouterBrowserDeps;
  let bridgeClient: BridgeHttpClient;
  let preference: BridgeCapabilityPreference;
  let bridgeAvailable: boolean;

  function createRouter(overrides?: Partial<SchedulerRouterDeps>) {
    return createSchedulerRouter({
      browser,
      bridgeClient,
      getBridgeAvailable: () => bridgeAvailable,
      getPreference: () => preference,
      idGen: makeIdGen(),
      tsGen: makeTsGen(),
      ...overrides,
    });
  }

  beforeEach(() => {
    idCounter = 0;
    browser = makeBrowserScheduler([makeTask('browser-task-001', 'browser-task')]);
    bridgeClient = makeBridgeClient();
    preference = 'auto';
    bridgeAvailable = true;
  });

  describe('createTask', () => {
    it('creates in browser when preference is prefer_browser', async () => {
      preference = 'prefer_browser';
      const router = createRouter();
      const task = makeTask('new-task-001', 'new-task');

      await router.createTask(task);

      expect(browser.createTask).toHaveBeenCalled();
      expect(bridgeClient.createSchedulerTask).not.toHaveBeenCalled();
    });

    it('creates in bridge when preference is prefer_bridge', async () => {
      preference = 'prefer_bridge';
      const router = createRouter();
      const task = makeTask('new-task-001', 'new-task');

      await router.createTask(task);

      expect(bridgeClient.createSchedulerTask).toHaveBeenCalled();
      expect(browser.createTask).not.toHaveBeenCalled();
    });

    it('creates in browser when auto mode', async () => {
      preference = 'auto';
      const router = createRouter();
      const task = makeTask('new-task-001', 'new-task');

      await router.createTask(task);

      expect(browser.createTask).toHaveBeenCalled();
    });
  });

  describe('listTasks', () => {
    it('returns only browser tasks when bridge unavailable', async () => {
      bridgeAvailable = false;
      const router = createRouter();

      const tasks = await router.listTasks();

      expect(tasks).toHaveLength(1);
      expect(tasks[0].name).toBe('browser-task');
    });

    it('merges browser and bridge tasks when bridge is available', async () => {
      const router = createRouter();

      const tasks = await router.listTasks();

      expect(tasks).toHaveLength(2);
      const names = tasks.map(t => t.name);
      expect(names).toContain('browser-task');
      expect(names).toContain('bridge-cleanup');
    });

    it('deduplicates by ID — keeps browser version when both exist', async () => {
      (bridgeClient.listSchedulerTasks as ReturnType<typeof vi.fn>).mockResolvedValue({
        tasks: [
          { id: 'browser-task-001', schedule: '0 * * * *', enabled: true, lastRunAt: null, nextRunAt: null, metadata: { name: 'bridge-version' } },
        ],
      });
      const router = createRouter();

      const tasks = await router.listTasks();

      expect(tasks).toHaveLength(1);
      expect(tasks[0].name).toBe('browser-task');
    });
  });

  describe('deleteTask', () => {
    it('deletes bridge task through bridge client', async () => {
      preference = 'prefer_bridge';
      const router = createRouter();
      // List tasks first to register bridge task IDs
      await router.listTasks();

      await router.deleteTask('bridge-task-001' as UUIDv7);

      expect(bridgeClient.deleteSchedulerTask).toHaveBeenCalledWith('bridge-task-001');
    });

    it('deletes browser task through browser', async () => {
      const router = createRouter();

      await router.deleteTask('browser-task-001' as UUIDv7);

      expect(browser.deleteTask).toHaveBeenCalledWith('browser-task-001');
    });
  });

  describe('getTask', () => {
    it('gets bridge task from bridge', async () => {
      const router = createRouter();
      // Register bridge tasks
      await router.listTasks();

      const task = await router.getTask('bridge-task-001' as UUIDv7);

      expect(task).toBeDefined();
      expect(task!.name).toBe('bridge-cleanup');
    });

    it('gets browser task from browser', async () => {
      const router = createRouter();

      const task = await router.getTask('browser-task-001' as UUIDv7);

      expect(task).toBeDefined();
      expect(task!.name).toBe('browser-task');
    });
  });

  describe('browser fallback when bridge unavailable', () => {
    it('all operations use browser when bridge is not available', async () => {
      bridgeAvailable = false;
      preference = 'auto';
      const router = createRouter();

      const tasks = await router.listTasks();
      expect(tasks).toHaveLength(1);

      const task = makeTask('new-001', 'new');
      await router.createTask(task);
      expect(browser.createTask).toHaveBeenCalled();
    });
  });
});
