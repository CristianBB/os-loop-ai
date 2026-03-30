import type {
  UUIDv7,
  IsoDateString,
  McpServerConnectionStatus,
  WakeLockPreference,
} from '@/types';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { McpConnectionManager } from '@/lib/mcp/connection-manager/mcp-connection-manager';
import type { FilesystemHandleRepository, ScheduledTaskRepository } from '@/lib/db/repositories/interfaces';
import type { WakeLockManager } from '@/lib/capabilities/wake-lock/wake-lock-manager';
import type { FileSystemHandleKind } from '@/types/filesystem';

// --- State interfaces ---

export interface McpServerState {
  serverId: string;
  serverName: string;
  status: McpServerConnectionStatus;
  toolCount: number;
  resourceCount: number;
  promptCount: number;
  connectedAt: IsoDateString;
}

export interface FilesystemHandleState {
  handleId: UUIDv7;
  name: string;
  kind: FileSystemHandleKind;
  grantedToSkillIds: UUIDv7[];
  grantedAt: IsoDateString;
}

export interface SchedulerTaskState {
  taskId: UUIDv7;
  taskName: string;
  enabled: boolean;
  nextRunAt: IsoDateString | null;
}

export interface WakeLockState {
  available: boolean;
  active: boolean;
  activeRunId: UUIDv7 | null;
  preference: WakeLockPreference;
}

export interface EnvironmentState {
  readonly mcpServers: ReadonlyMap<string, McpServerState>;
  readonly filesystemHandles: ReadonlyMap<string, FilesystemHandleState>;
  readonly schedulerTasks: ReadonlyMap<string, SchedulerTaskState>;
  readonly wakeLock: WakeLockState;
  readonly lastUpdatedAt: IsoDateString;
}

export interface EnvironmentStateStore {
  getState(): EnvironmentState;
  dispose(): void;
}

// --- Dependencies ---

export interface EnvironmentStateStoreDeps {
  eventBus: RuntimeEventBus;
  mcpConnectionManager?: McpConnectionManager;
  filesystemHandleRepo?: FilesystemHandleRepository;
  scheduledTaskRepo?: ScheduledTaskRepository;
  wakeLockManager?: WakeLockManager;
  getWakeLockPreference: () => WakeLockPreference;
  tsGen: () => IsoDateString;
}

// --- Factory ---

export async function createEnvironmentStateStore(
  deps: EnvironmentStateStoreDeps,
): Promise<EnvironmentStateStore> {
  const mcpServers = new Map<string, McpServerState>();
  const filesystemHandles = new Map<string, FilesystemHandleState>();
  const schedulerTasks = new Map<string, SchedulerTaskState>();
  let wakeLock: WakeLockState = {
    available: typeof navigator !== 'undefined' && 'wakeLock' in navigator,
    active: deps.wakeLockManager?.isActive() ?? false,
    activeRunId: deps.wakeLockManager?.activeRunId() ?? null,
    preference: deps.getWakeLockPreference(),
  };
  let lastUpdatedAt = deps.tsGen();
  let disposed = false;

  // Seed MCP servers from connection manager
  if (deps.mcpConnectionManager) {
    const connected = deps.mcpConnectionManager.getAllConnectedCapabilities();
    for (const [id, { serverName, capabilities }] of connected.entries()) {
      mcpServers.set(id, {
        serverId: id,
        serverName,
        status: deps.mcpConnectionManager.getStatus(id),
        toolCount: capabilities.tools.length,
        resourceCount: capabilities.resources.length,
        promptCount: capabilities.prompts.length,
        connectedAt: lastUpdatedAt,
      });
    }
  }

  // Seed filesystem handles
  if (deps.filesystemHandleRepo) {
    const handles = await deps.filesystemHandleRepo.getAll();
    for (const h of handles) {
      filesystemHandles.set(h.id, {
        handleId: h.id,
        name: h.name,
        kind: h.kind,
        grantedToSkillIds: h.grantedToSkillIds,
        grantedAt: h.createdAt,
      });
    }
  }

  // Seed scheduler tasks
  if (deps.scheduledTaskRepo) {
    const tasks = await deps.scheduledTaskRepo.getAll();
    for (const t of tasks) {
      schedulerTasks.set(t.id, {
        taskId: t.id,
        taskName: t.name,
        enabled: t.enabled,
        nextRunAt: t.nextRunAt,
      });
    }
  }

  // --- Event subscriptions ---
  const unsubscribers: Array<() => void> = [];

  unsubscribers.push(
    deps.eventBus.subscribe('mcp.server.connected', (event) => {
      if (disposed) return;
      const { serverId, serverName, toolCount, resourceCount, promptCount } = event.payload;
      mcpServers.set(serverId, {
        serverId,
        serverName,
        status: 'connected',
        toolCount,
        resourceCount,
        promptCount,
        connectedAt: event.timestamp,
      });
      lastUpdatedAt = deps.tsGen();
    }),
  );

  unsubscribers.push(
    deps.eventBus.subscribe('mcp.server.disconnected', (event) => {
      if (disposed) return;
      mcpServers.delete(event.payload.serverId);
      lastUpdatedAt = deps.tsGen();
    }),
  );

  unsubscribers.push(
    deps.eventBus.subscribe('mcp.server.error', (event) => {
      if (disposed) return;
      const existing = mcpServers.get(event.payload.serverId);
      if (existing) {
        mcpServers.set(event.payload.serverId, { ...existing, status: 'error' });
      }
      lastUpdatedAt = deps.tsGen();
    }),
  );

  unsubscribers.push(
    deps.eventBus.subscribe('mcp.capabilities.discovered', (event) => {
      if (disposed) return;
      const { serverId, serverName, toolCount, resourceCount, promptCount } = event.payload;
      const existing = mcpServers.get(serverId);
      if (existing) {
        mcpServers.set(serverId, { ...existing, toolCount, resourceCount, promptCount });
      } else {
        mcpServers.set(serverId, {
          serverId,
          serverName,
          status: 'connected',
          toolCount,
          resourceCount,
          promptCount,
          connectedAt: event.timestamp,
        });
      }
      lastUpdatedAt = deps.tsGen();
    }),
  );

  unsubscribers.push(
    deps.eventBus.subscribe('wake_lock.acquired', (event) => {
      if (disposed) return;
      wakeLock = {
        ...wakeLock,
        active: true,
        activeRunId: event.payload.runId as UUIDv7,
      };
      lastUpdatedAt = deps.tsGen();
    }),
  );

  unsubscribers.push(
    deps.eventBus.subscribe('wake_lock.released', () => {
      if (disposed) return;
      wakeLock = { ...wakeLock, active: false, activeRunId: null };
      lastUpdatedAt = deps.tsGen();
    }),
  );

  unsubscribers.push(
    deps.eventBus.subscribe('wake_lock.reacquired', (event) => {
      if (disposed) return;
      wakeLock = {
        ...wakeLock,
        active: true,
        activeRunId: event.payload.runId as UUIDv7,
      };
      lastUpdatedAt = deps.tsGen();
    }),
  );

  unsubscribers.push(
    deps.eventBus.subscribe('scheduler.task_triggered', (event) => {
      if (disposed) return;
      const existing = schedulerTasks.get(event.payload.taskId);
      if (existing) {
        schedulerTasks.set(event.payload.taskId, {
          ...existing,
          taskName: event.payload.taskName,
        });
      }
      lastUpdatedAt = deps.tsGen();
    }),
  );

  unsubscribers.push(
    deps.eventBus.subscribe('filesystem.handle_opened', (event) => {
      if (disposed) return;
      const { handleId, name, kind, skillId } = event.payload;
      filesystemHandles.set(handleId, {
        handleId: handleId as UUIDv7,
        name,
        kind: kind as import('@/types/filesystem').FileSystemHandleKind,
        grantedToSkillIds: [skillId as UUIDv7],
        grantedAt: event.timestamp,
      });
      lastUpdatedAt = deps.tsGen();
    }),
  );

  unsubscribers.push(
    deps.eventBus.subscribe('filesystem.handle_revoked', (event) => {
      if (disposed) return;
      filesystemHandles.delete(event.payload.handleId);
      lastUpdatedAt = deps.tsGen();
    }),
  );

  unsubscribers.push(
    deps.eventBus.subscribe('scheduler.task_created', (event) => {
      if (disposed) return;
      const { taskId, taskName, enabled } = event.payload;
      schedulerTasks.set(taskId, {
        taskId: taskId as UUIDv7,
        taskName,
        enabled,
        nextRunAt: null,
      });
      lastUpdatedAt = deps.tsGen();
    }),
  );

  unsubscribers.push(
    deps.eventBus.subscribe('scheduler.task_updated', (event) => {
      if (disposed) return;
      const existing = schedulerTasks.get(event.payload.taskId);
      if (existing) {
        schedulerTasks.set(event.payload.taskId, {
          ...existing,
          taskName: event.payload.taskName,
        });
      }
      lastUpdatedAt = deps.tsGen();
    }),
  );

  unsubscribers.push(
    deps.eventBus.subscribe('scheduler.task_deleted', (event) => {
      if (disposed) return;
      schedulerTasks.delete(event.payload.taskId);
      lastUpdatedAt = deps.tsGen();
    }),
  );

  return {
    getState(): EnvironmentState {
      return {
        mcpServers: new Map(mcpServers),
        filesystemHandles: new Map(filesystemHandles),
        schedulerTasks: new Map(schedulerTasks),
        wakeLock: { ...wakeLock },
        lastUpdatedAt,
      };
    },
    dispose(): void {
      disposed = true;
      for (const unsub of unsubscribers) {
        unsub();
      }
      unsubscribers.length = 0;
    },
  };
}
