import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createWakeLockStore } from '@/stores/wake-lock-store';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { RuntimeEventBus } from '@/lib/events/runtime-event-bus';
import type { UUIDv7, IsoDateString } from '@/types';

let idCounter = 0;
const idGen = () => `01942e8f-0000-7000-8000-${String(++idCounter).padStart(12, '0')}` as UUIDv7;
const tsGen = () => '2025-03-01T00:00:00.000Z' as IsoDateString;

function makeWakeLockManager() {
  return {
    isActive: vi.fn(() => false),
    activeRunId: vi.fn(() => null),
    acquire: vi.fn(),
    release: vi.fn(),
    dispose: vi.fn(),
  };
}

let eventBus: RuntimeEventBus;

beforeEach(() => {
  idCounter = 0;
  eventBus = createRuntimeEventBus({ idGen, tsGen });
});

describe('WakeLockStore', () => {
  it('loadState reads from wakeLockManager and preference', async () => {
    const wakeLockManager = makeWakeLockManager();
    wakeLockManager.isActive.mockReturnValue(true);
    const runId = idGen();
    wakeLockManager.activeRunId.mockReturnValue(runId);

    const loadPreference = vi.fn(async () => 'always_acquire' as const);
    const savePreference = vi.fn(async () => {});

    const store = createWakeLockStore({
      wakeLockManager,
      eventBus,
      loadPreference,
      savePreference,
    });

    await store.getState().loadState();

    const state = store.getState();
    expect(state.active).toBe(true);
    expect(state.activeRunId).toBe(runId);
    expect(state.preference).toBe('always_acquire');
    expect(state.loading).toBe(false);
    expect(loadPreference).toHaveBeenCalledTimes(1);
  });

  it('updatePreference saves and updates state', async () => {
    const savePreference = vi.fn(async () => {});
    const store = createWakeLockStore({
      wakeLockManager: makeWakeLockManager(),
      eventBus,
      loadPreference: vi.fn(async () => 'ask_every_time' as const),
      savePreference,
    });

    expect(store.getState().preference).toBe('ask_every_time');

    await store.getState().updatePreference('always_acquire');

    expect(store.getState().preference).toBe('always_acquire');
    expect(savePreference).toHaveBeenCalledWith('always_acquire');
  });

  it('reacts to wake_lock.acquired event', () => {
    const store = createWakeLockStore({
      wakeLockManager: makeWakeLockManager(),
      eventBus,
      loadPreference: vi.fn(async () => 'ask_every_time' as const),
      savePreference: vi.fn(async () => {}),
    });

    expect(store.getState().active).toBe(false);

    const runId = idGen();
    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'wake_lock.acquired',
      payload: { runId },
    });

    expect(store.getState().active).toBe(true);
    expect(store.getState().activeRunId).toBe(runId);
  });

  it('reacts to wake_lock.released event', () => {
    const store = createWakeLockStore({
      wakeLockManager: makeWakeLockManager(),
      eventBus,
      loadPreference: vi.fn(async () => 'ask_every_time' as const),
      savePreference: vi.fn(async () => {}),
    });

    // First acquire
    const runId = idGen();
    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'wake_lock.acquired',
      payload: { runId },
    });

    expect(store.getState().active).toBe(true);

    // Then release
    eventBus.emit({
      eventId: idGen(),
      runId,
      timestamp: tsGen(),
      type: 'wake_lock.released',
      payload: { runId, reason: 'explicit' },
    });

    expect(store.getState().active).toBe(false);
    expect(store.getState().activeRunId).toBeNull();
  });
});
