/**
 * Scheduler router — routes task operations to browser or bridge backend
 * based on availability and preference.
 *
 * Bridge tasks and browser tasks coexist. listTasks() merges both.
 */

import type { ScheduledTask, UUIDv7, IsoDateString } from '@/types';
import type { BridgeCapabilityPreference } from '@/types/bridge';
import type { BridgeHttpClient } from '@/lib/bridge/client/bridge-http-client';
import { bridgeTaskToLocal, localTaskToBridgeCreate } from './bridge-task-mapper';

export interface SchedulerRouterBrowserDeps {
  createTask(task: ScheduledTask): Promise<void>;
  updateTask(id: UUIDv7, patch: Partial<ScheduledTask>): Promise<void>;
  deleteTask(id: UUIDv7): Promise<void>;
  listTasks(): Promise<ScheduledTask[]>;
  getTask(id: UUIDv7): Promise<ScheduledTask | undefined>;
}

export interface SchedulerRouterDeps {
  readonly browser: SchedulerRouterBrowserDeps;
  readonly bridgeClient: BridgeHttpClient | null;
  readonly getBridgeAvailable: () => boolean;
  readonly getPreference: () => BridgeCapabilityPreference;
  readonly idGen: () => UUIDv7;
  readonly tsGen: () => IsoDateString;
}

export interface SchedulerRouter {
  createTask(task: ScheduledTask): Promise<void>;
  updateTask(id: UUIDv7, patch: Partial<ScheduledTask>): Promise<void>;
  deleteTask(id: UUIDv7): Promise<void>;
  listTasks(): Promise<ScheduledTask[]>;
  getTask(id: UUIDv7): Promise<ScheduledTask | undefined>;
}

export function createSchedulerRouter(deps: SchedulerRouterDeps): SchedulerRouter {
  // Track which tasks were created via bridge
  const bridgeTaskIds = new Set<string>();

  function shouldUseBridge(): boolean {
    const pref = deps.getPreference();
    const available = deps.getBridgeAvailable() && deps.bridgeClient !== null;
    if (pref === 'prefer_browser') return false;
    if (pref === 'prefer_bridge') return available;
    // auto: use browser (bridge is explicit opt-in for scheduler)
    return false;
  }

  async function createTask(task: ScheduledTask): Promise<void> {
    if (shouldUseBridge()) {
      const req = localTaskToBridgeCreate(task);
      await deps.bridgeClient!.createSchedulerTask(req);
      bridgeTaskIds.add(task.id);
      return;
    }
    return deps.browser.createTask(task);
  }

  async function updateTask(id: UUIDv7, patch: Partial<ScheduledTask>): Promise<void> {
    if (bridgeTaskIds.has(id) && deps.bridgeClient && deps.getBridgeAvailable()) {
      await deps.bridgeClient.updateSchedulerTask(id, {
        schedule: patch.schedule?.cronExpression ?? undefined,
        enabled: patch.enabled,
        metadata: patch.name ? { name: patch.name, description: patch.description ?? '' } : undefined,
      });
      return;
    }
    return deps.browser.updateTask(id, patch);
  }

  async function deleteTask(id: UUIDv7): Promise<void> {
    if (bridgeTaskIds.has(id) && deps.bridgeClient && deps.getBridgeAvailable()) {
      await deps.bridgeClient.deleteSchedulerTask(id);
      bridgeTaskIds.delete(id);
      return;
    }
    return deps.browser.deleteTask(id);
  }

  async function listTasks(): Promise<ScheduledTask[]> {
    const browserTasks = await deps.browser.listTasks();

    if (!deps.bridgeClient || !deps.getBridgeAvailable()) {
      return browserTasks;
    }

    try {
      const response = await deps.bridgeClient.listSchedulerTasks();
      const bridgeTasks = response.tasks.map(bridgeTaskToLocal);

      // Track bridge task IDs
      for (const t of bridgeTasks) {
        bridgeTaskIds.add(t.id);
      }

      // Merge, deduplicating by ID (bridge version wins if both exist)
      const browserById = new Map(browserTasks.map(t => [t.id, t]));
      const merged = [...browserTasks];
      for (const bt of bridgeTasks) {
        if (!browserById.has(bt.id)) {
          merged.push(bt);
        }
      }
      return merged;
    } catch {
      // Bridge list failed — return browser tasks only
      return browserTasks;
    }
  }

  async function getTask(id: UUIDv7): Promise<ScheduledTask | undefined> {
    if (bridgeTaskIds.has(id) && deps.bridgeClient && deps.getBridgeAvailable()) {
      try {
        const bridge = await deps.bridgeClient.getSchedulerTask(id);
        return bridgeTaskToLocal(bridge);
      } catch {
        // Fall through to browser
      }
    }
    return deps.browser.getTask(id);
  }

  return { createTask, updateTask, deleteTask, listTasks, getTask };
}
