import { describe, it, expect, beforeEach } from 'vitest';
import type { UUIDv7, IsoDateString, RuntimeEvent } from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import { createEnvironmentStateStore } from '@/lib/runtime/environment-state/environment-state-store';

let counter = 0;
const idGen = () => `test-${++counter}` as UUIDv7;
const tsGen = () => '2026-03-26T00:00:00.000Z' as IsoDateString;

describe('EnvironmentStateStore event subscriptions', () => {
  let eventBus: RuntimeEventBus;

  beforeEach(() => {
    counter = 0;
    eventBus = createRuntimeEventBus({ idGen, tsGen });
  });

  it('adds filesystem handle on filesystem.handle_opened event', async () => {
    const store = await createEnvironmentStateStore({
      eventBus,
      getWakeLockPreference: () => 'ask',
      tsGen,
    });

    eventBus.emit({
      eventId: idGen(),
      runId: idGen(),
      timestamp: tsGen(),
      type: 'filesystem.handle_opened',
      payload: {
        handleId: 'handle-1',
        name: 'file.txt',
        kind: 'file',
        skillId: 'skill-1',
      },
    });

    const state = store.getState();
    expect(state.filesystemHandles.size).toBe(1);
    const handle = state.filesystemHandles.get('handle-1');
    expect(handle).toBeDefined();
    expect(handle!.name).toBe('file.txt');
    expect(handle!.kind).toBe('file');
    expect(handle!.grantedToSkillIds).toEqual(['skill-1']);

    store.dispose();
  });

  it('removes filesystem handle on filesystem.handle_revoked event', async () => {
    const store = await createEnvironmentStateStore({
      eventBus,
      getWakeLockPreference: () => 'ask',
      tsGen,
    });

    // Add a handle
    eventBus.emit({
      eventId: idGen(), runId: idGen(), timestamp: tsGen(),
      type: 'filesystem.handle_opened',
      payload: { handleId: 'handle-1', name: 'file.txt', kind: 'file', skillId: 'skill-1' },
    });
    expect(store.getState().filesystemHandles.size).toBe(1);

    // Revoke it
    eventBus.emit({
      eventId: idGen(), runId: idGen(), timestamp: tsGen(),
      type: 'filesystem.handle_revoked',
      payload: { handleId: 'handle-1', reason: 'user revoked' },
    });

    expect(store.getState().filesystemHandles.size).toBe(0);
    store.dispose();
  });

  it('adds scheduler task on scheduler.task_created event', async () => {
    const store = await createEnvironmentStateStore({
      eventBus,
      getWakeLockPreference: () => 'ask',
      tsGen,
    });

    eventBus.emit({
      eventId: idGen(), runId: idGen(), timestamp: tsGen(),
      type: 'scheduler.task_created',
      payload: { taskId: 'task-1', taskName: 'Daily Backup', scheduleType: 'interval', enabled: true },
    });

    const state = store.getState();
    expect(state.schedulerTasks.size).toBe(1);
    const task = state.schedulerTasks.get('task-1');
    expect(task).toBeDefined();
    expect(task!.taskName).toBe('Daily Backup');
    expect(task!.enabled).toBe(true);

    store.dispose();
  });

  it('updates scheduler task on scheduler.task_updated event', async () => {
    const store = await createEnvironmentStateStore({
      eventBus,
      getWakeLockPreference: () => 'ask',
      tsGen,
    });

    // Create task first
    eventBus.emit({
      eventId: idGen(), runId: idGen(), timestamp: tsGen(),
      type: 'scheduler.task_created',
      payload: { taskId: 'task-1', taskName: 'Old Name', scheduleType: 'interval', enabled: true },
    });

    // Update it
    eventBus.emit({
      eventId: idGen(), runId: idGen(), timestamp: tsGen(),
      type: 'scheduler.task_updated',
      payload: { taskId: 'task-1', taskName: 'New Name', changes: ['name'] },
    });

    const task = store.getState().schedulerTasks.get('task-1');
    expect(task!.taskName).toBe('New Name');

    store.dispose();
  });

  it('removes scheduler task on scheduler.task_deleted event', async () => {
    const store = await createEnvironmentStateStore({
      eventBus,
      getWakeLockPreference: () => 'ask',
      tsGen,
    });

    // Create then delete
    eventBus.emit({
      eventId: idGen(), runId: idGen(), timestamp: tsGen(),
      type: 'scheduler.task_created',
      payload: { taskId: 'task-1', taskName: 'Task', scheduleType: 'interval', enabled: true },
    });
    expect(store.getState().schedulerTasks.size).toBe(1);

    eventBus.emit({
      eventId: idGen(), runId: idGen(), timestamp: tsGen(),
      type: 'scheduler.task_deleted',
      payload: { taskId: 'task-1', taskName: 'Task' },
    });
    expect(store.getState().schedulerTasks.size).toBe(0);

    store.dispose();
  });

  it('does not update state after dispose', async () => {
    const store = await createEnvironmentStateStore({
      eventBus,
      getWakeLockPreference: () => 'ask',
      tsGen,
    });

    store.dispose();

    eventBus.emit({
      eventId: idGen(), runId: idGen(), timestamp: tsGen(),
      type: 'filesystem.handle_opened',
      payload: { handleId: 'handle-1', name: 'file.txt', kind: 'file', skillId: 'skill-1' },
    });

    expect(store.getState().filesystemHandles.size).toBe(0);
  });
});
