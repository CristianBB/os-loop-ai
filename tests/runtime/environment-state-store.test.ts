import { describe, it, expect, vi } from 'vitest';
import type { UUIDv7, IsoDateString, McpServerConnectionStatus, WakeLockPreference } from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { McpConnectionManager } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import type { FilesystemHandleRepository, ScheduledTaskRepository } from '@/lib/db/repositories/interfaces';
import type { WakeLockManager } from '@/lib/capabilities/wake-lock/wake-lock-manager';
import {
  createEnvironmentStateStore,
  type EnvironmentStateStoreDeps,
} from '@/lib/runtime/environment-state/environment-state-store';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { makeSequentialIdGen, makeTimestampGen } from './runtime-test-helpers';

const idGen = makeSequentialIdGen();
const tsGen = makeTimestampGen();

function makeEventBus(): RuntimeEventBus {
  return createRuntimeEventBus({ idGen, tsGen });
}

function makeStubMcpConnectionManager(
  servers: Map<UUIDv7, { serverName: string; capabilities: { tools: unknown[]; resources: unknown[]; prompts: unknown[] } }> = new Map(),
  statuses: Map<UUIDv7, McpServerConnectionStatus> = new Map(),
): McpConnectionManager {
  return {
    async connect() { return { tools: [], resources: [], prompts: [] }; },
    async disconnect() {},
    async disconnectAll() {},
    getStatus(serverId: UUIDv7) { return statuses.get(serverId) ?? 'disconnected'; },
    getCapabilities(serverId: UUIDv7) { return servers.get(serverId)?.capabilities ?? null; },
    getAllConnectedCapabilities() { return servers; },
    async connectEnabledServers() {},
    async callTool() { return {}; },
  };
}

function makeStubFilesystemHandleRepo(
  handles: Array<{ id: UUIDv7; kind: 'file' | 'directory'; name: string; handle: unknown; grantedToSkillIds: UUIDv7[]; createdAt: IsoDateString }> = [],
): FilesystemHandleRepository {
  return {
    async get(id: string) { return handles.find(h => h.id === id) as never; },
    async getAll() { return handles as never[]; },
    async put() { return ''; },
    async bulkPut() { return []; },
    async delete() {},
    async count() { return handles.length; },
    async clear() {},
    async getBySkillId(skillId: UUIDv7) { return handles.filter(h => h.grantedToSkillIds.includes(skillId)) as never[]; },
    async grantToSkill() {},
    async revokeFromSkill() {},
    async deleteBySkillId() {},
  };
}

function makeStubScheduledTaskRepo(
  tasks: Array<{ id: UUIDv7; name: string; enabled: boolean; nextRunAt: IsoDateString | null; schedule: { type: string }; description: string; lastRunId: null; missedRunPolicy: string; retryPolicy: null; executionMode: string; createdAt: IsoDateString; updatedAt: IsoDateString }> = [],
): ScheduledTaskRepository {
  return {
    async get(id: string) { return tasks.find(t => t.id === id) as never; },
    async getAll() { return tasks as never[]; },
    async put() { return ''; },
    async bulkPut() { return []; },
    async delete() {},
    async count() { return tasks.length; },
    async clear() {},
    async getEnabled() { return tasks.filter(t => t.enabled) as never[]; },
    async getDueBy() { return []; },
  };
}

function makeStubWakeLockManager(active = false, runId: UUIDv7 | null = null): WakeLockManager {
  return {
    async acquire() { return true; },
    async release() {},
    isActive() { return active; },
    activeRunId() { return runId; },
    dispose() {},
  };
}

function makeDeps(overrides: Partial<EnvironmentStateStoreDeps> = {}): EnvironmentStateStoreDeps {
  return {
    eventBus: makeEventBus(),
    mcpConnectionManager: makeStubMcpConnectionManager(),
    filesystemHandleRepo: makeStubFilesystemHandleRepo(),
    scheduledTaskRepo: makeStubScheduledTaskRepo(),
    wakeLockManager: makeStubWakeLockManager(),
    getWakeLockPreference: () => 'ask_every_time' as WakeLockPreference,
    tsGen,
    ...overrides,
  };
}

describe('EnvironmentStateStore', () => {
  it('seeds initial state from repos and managers', async () => {
    const mcpServers = new Map<UUIDv7, { serverName: string; capabilities: { tools: unknown[]; resources: unknown[]; prompts: unknown[] } }>([
      ['srv-1' as UUIDv7, { serverName: 'GitHub', capabilities: { tools: [{ name: 'search' }], resources: [], prompts: [] } }],
    ]);
    const statuses = new Map<UUIDv7, McpServerConnectionStatus>([
      ['srv-1' as UUIDv7, 'connected'],
    ]);

    const deps = makeDeps({
      mcpConnectionManager: makeStubMcpConnectionManager(mcpServers, statuses),
      filesystemHandleRepo: makeStubFilesystemHandleRepo([
        {
          id: 'h-1' as UUIDv7,
          kind: 'file',
          name: 'readme.md',
          handle: {} as unknown,
          grantedToSkillIds: [],
          createdAt: tsGen(),
        },
      ]),
      scheduledTaskRepo: makeStubScheduledTaskRepo([
        {
          id: 't-1' as UUIDv7,
          name: 'daily-sync',
          enabled: true,
          nextRunAt: '2025-01-16T00:00:00.000Z' as IsoDateString,
          schedule: { type: 'cron' },
          description: 'Daily sync',
          lastRunId: null,
          missedRunPolicy: 'skip',
          retryPolicy: null,
          executionMode: 'local',
          systemToolScope: null,
          createdAt: tsGen(),
          updatedAt: tsGen(),
        },
      ]),
      wakeLockManager: makeStubWakeLockManager(true, 'run-1' as UUIDv7),
    });

    const store = await createEnvironmentStateStore(deps);
    const state = store.getState();

    expect(state.mcpServers.size).toBe(1);
    expect(state.mcpServers.get('srv-1')?.serverName).toBe('GitHub');
    expect(state.mcpServers.get('srv-1')?.toolCount).toBe(1);
    expect(state.mcpServers.get('srv-1')?.status).toBe('connected');

    expect(state.filesystemHandles.size).toBe(1);
    expect(state.filesystemHandles.get('h-1')?.name).toBe('readme.md');

    expect(state.schedulerTasks.size).toBe(1);
    expect(state.schedulerTasks.get('t-1')?.taskName).toBe('daily-sync');

    expect(state.wakeLock.active).toBe(true);
    expect(state.wakeLock.activeRunId).toBe('run-1');
    expect(state.wakeLock.preference).toBe('ask_every_time');

    store.dispose();
  });

  it('updates MCP server state on mcp.server.connected event', async () => {
    const eventBus = makeEventBus();
    const store = await createEnvironmentStateStore(makeDeps({ eventBus }));

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'mcp.server.connected',
      payload: {
        serverId: 'srv-new',
        serverName: 'Slack',
        toolCount: 3,
        resourceCount: 1,
        promptCount: 0,
      },
    });

    const state = store.getState();
    expect(state.mcpServers.size).toBe(1);
    expect(state.mcpServers.get('srv-new')?.serverName).toBe('Slack');
    expect(state.mcpServers.get('srv-new')?.toolCount).toBe(3);
    expect(state.mcpServers.get('srv-new')?.status).toBe('connected');

    store.dispose();
  });

  it('removes MCP server on mcp.server.disconnected event', async () => {
    const mcpServers = new Map<UUIDv7, { serverName: string; capabilities: { tools: unknown[]; resources: unknown[]; prompts: unknown[] } }>([
      ['srv-1' as UUIDv7, { serverName: 'GitHub', capabilities: { tools: [], resources: [], prompts: [] } }],
    ]);
    const statuses = new Map<UUIDv7, McpServerConnectionStatus>([
      ['srv-1' as UUIDv7, 'connected'],
    ]);
    const eventBus = makeEventBus();
    const store = await createEnvironmentStateStore(makeDeps({
      eventBus,
      mcpConnectionManager: makeStubMcpConnectionManager(mcpServers, statuses),
    }));

    expect(store.getState().mcpServers.size).toBe(1);

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'mcp.server.disconnected',
      payload: { serverId: 'srv-1', serverName: 'GitHub', reason: 'manual' },
    });

    expect(store.getState().mcpServers.size).toBe(0);
    store.dispose();
  });

  it('updates MCP server status on mcp.server.error event', async () => {
    const eventBus = makeEventBus();
    const store = await createEnvironmentStateStore(makeDeps({ eventBus }));

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'mcp.server.connected',
      payload: { serverId: 'srv-1', serverName: 'GitHub', toolCount: 2, resourceCount: 0, promptCount: 0 },
    });

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'mcp.server.error',
      payload: { serverId: 'srv-1', serverName: 'GitHub', error: 'timeout' },
    });

    expect(store.getState().mcpServers.get('srv-1')?.status).toBe('error');
    store.dispose();
  });

  it('updates capability counts on mcp.capabilities.discovered event', async () => {
    const eventBus = makeEventBus();
    const store = await createEnvironmentStateStore(makeDeps({ eventBus }));

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'mcp.server.connected',
      payload: { serverId: 'srv-1', serverName: 'GitHub', toolCount: 1, resourceCount: 0, promptCount: 0 },
    });

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'mcp.capabilities.discovered',
      payload: { serverId: 'srv-1', serverName: 'GitHub', toolCount: 5, resourceCount: 2, promptCount: 1 },
    });

    const server = store.getState().mcpServers.get('srv-1');
    expect(server?.toolCount).toBe(5);
    expect(server?.resourceCount).toBe(2);
    expect(server?.promptCount).toBe(1);
    store.dispose();
  });

  it('updates wake lock state on acquire/release events', async () => {
    const eventBus = makeEventBus();
    const store = await createEnvironmentStateStore(makeDeps({ eventBus }));

    expect(store.getState().wakeLock.active).toBe(false);

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'wake_lock.acquired',
      payload: { runId: 'run-42' },
    });

    expect(store.getState().wakeLock.active).toBe(true);
    expect(store.getState().wakeLock.activeRunId).toBe('run-42');

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'wake_lock.released',
      payload: { runId: 'run-42', reason: 'explicit' },
    });

    expect(store.getState().wakeLock.active).toBe(false);
    expect(store.getState().wakeLock.activeRunId).toBeNull();

    store.dispose();
  });

  it('updates wake lock on reacquired event', async () => {
    const eventBus = makeEventBus();
    const store = await createEnvironmentStateStore(makeDeps({ eventBus }));

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'wake_lock.reacquired',
      payload: { runId: 'run-99' },
    });

    expect(store.getState().wakeLock.active).toBe(true);
    expect(store.getState().wakeLock.activeRunId).toBe('run-99');

    store.dispose();
  });

  it('dispose stops processing events', async () => {
    const eventBus = makeEventBus();
    const store = await createEnvironmentStateStore(makeDeps({ eventBus }));

    store.dispose();

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'mcp.server.connected',
      payload: { serverId: 'srv-after', serverName: 'After', toolCount: 1, resourceCount: 0, promptCount: 0 },
    });

    expect(store.getState().mcpServers.size).toBe(0);
  });

  it('returns empty state when no data is available', async () => {
    const store = await createEnvironmentStateStore(makeDeps());
    const state = store.getState();

    expect(state.mcpServers.size).toBe(0);
    expect(state.filesystemHandles.size).toBe(0);
    expect(state.schedulerTasks.size).toBe(0);
    expect(state.wakeLock.active).toBe(false);
    expect(state.wakeLock.activeRunId).toBeNull();

    store.dispose();
  });
});
