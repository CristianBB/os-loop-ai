import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { UUIDv7, IsoDateString, RuntimeEvent } from '@/types';
import { createRuntimeEventBus } from '@/lib/events/runtime-event-bus';
import {
  createWakeLockManager,
  type WakeLockManager,
} from '@/lib/capabilities/wake-lock/wake-lock-manager';

// --- Mock WakeLockSentinel ---

function createMockSentinel() {
  const listeners = new Map<string, Set<() => void>>();
  return {
    released: false,
    addEventListener(event: string, cb: () => void) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(cb);
    },
    removeEventListener(event: string, cb: () => void) {
      listeners.get(event)?.delete(cb);
    },
    async release() {
      this.released = true;
      for (const cb of listeners.get('release') ?? []) cb();
    },
    _fireRelease() {
      this.released = true;
      for (const cb of listeners.get('release') ?? []) cb();
    },
  };
}

// --- Helpers ---

let counter = 0;
const idGen = () => `test-${++counter}` as UUIDv7;
const tsGen = () => new Date().toISOString() as IsoDateString;

function createTestEventBus() {
  const events: RuntimeEvent[] = [];
  const bus = createRuntimeEventBus({ idGen, tsGen });
  bus.subscribeAll((e) => events.push(e));
  return { bus, events };
}

describe('WakeLockManager', () => {
  let manager: WakeLockManager;
  let events: RuntimeEvent[];
  let mockSentinel: ReturnType<typeof createMockSentinel>;
  let visibilityListeners: Array<() => void>;
  let originalVisibilityState: PropertyDescriptor | undefined;

  beforeEach(() => {
    counter = 0;
    mockSentinel = createMockSentinel();
    visibilityListeners = [];

    // Mock navigator.wakeLock
    Object.defineProperty(navigator, 'wakeLock', {
      value: {
        request: vi.fn().mockResolvedValue(mockSentinel),
      },
      writable: true,
      configurable: true,
    });

    // Track visibilitychange listeners
    originalVisibilityState = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    vi.spyOn(document, 'addEventListener').mockImplementation((event: string, cb: unknown) => {
      if (event === 'visibilitychange') visibilityListeners.push(cb as () => void);
    });
    vi.spyOn(document, 'removeEventListener').mockImplementation(() => {});

    const { bus, events: e } = createTestEventBus();
    events = e;
    manager = createWakeLockManager({ eventBus: bus, idGen, tsGen });
  });

  afterEach(() => {
    manager.dispose();
    vi.restoreAllMocks();
    if (originalVisibilityState) {
      Object.defineProperty(document, 'visibilityState', originalVisibilityState);
    }
  });

  it('acquires wake lock and emits wake_lock.acquired', async () => {
    const runId = 'run-1' as UUIDv7;
    const result = await manager.acquire(runId);

    expect(result).toBe(true);
    expect(manager.isActive()).toBe(true);
    expect(manager.activeRunId()).toBe(runId);
    expect(navigator.wakeLock.request).toHaveBeenCalledWith('screen');

    const acquired = events.find((e) => e.type === 'wake_lock.acquired');
    expect(acquired).toBeDefined();
    expect(acquired!.payload).toEqual({ runId: 'run-1' });
  });

  it('returns false and emits wake_lock.rejected when API is unavailable', async () => {
    // Remove wakeLock API
    Object.defineProperty(navigator, 'wakeLock', {
      value: undefined,
      writable: true,
      configurable: true,
    });

    const runId = 'run-2' as UUIDv7;
    const result = await manager.acquire(runId);

    expect(result).toBe(false);
    expect(manager.isActive()).toBe(false);

    const rejected = events.find((e) => e.type === 'wake_lock.rejected');
    expect(rejected).toBeDefined();
    expect(rejected!.payload).toEqual({
      runId: 'run-2',
      error: 'Wake Lock API not available',
    });
  });

  it('returns false and emits wake_lock.rejected when request throws', async () => {
    (navigator.wakeLock.request as ReturnType<typeof vi.fn>).mockRejectedValue(
      new DOMException('Not allowed', 'NotAllowedError'),
    );

    const runId = 'run-3' as UUIDv7;
    const result = await manager.acquire(runId);

    expect(result).toBe(false);
    expect(manager.isActive()).toBe(false);

    const rejected = events.find((e) => e.type === 'wake_lock.rejected');
    expect(rejected).toBeDefined();
    expect((rejected!.payload as { error: string }).error).toContain('Not allowed');
  });

  it('releases wake lock and emits wake_lock.released', async () => {
    const runId = 'run-4' as UUIDv7;
    await manager.acquire(runId);

    await manager.release(runId, 'explicit');

    expect(manager.isActive()).toBe(false);
    expect(manager.activeRunId()).toBeNull();
    expect(mockSentinel.released).toBe(true);

    const released = events.find((e) => e.type === 'wake_lock.released');
    expect(released).toBeDefined();
    expect(released!.payload).toEqual({ runId: 'run-4', reason: 'explicit' });
  });

  it('ignores release for a different runId', async () => {
    const runId = 'run-5' as UUIDv7;
    await manager.acquire(runId);

    await manager.release('run-other' as UUIDv7, 'explicit');

    expect(manager.isActive()).toBe(true);
    expect(manager.activeRunId()).toBe(runId);
  });

  it('emits wake_lock.released with reason system when sentinel fires release', async () => {
    const runId = 'run-6' as UUIDv7;
    await manager.acquire(runId);

    // Simulate system releasing the sentinel
    mockSentinel._fireRelease();

    expect(manager.isActive()).toBe(false);

    const released = events.filter((e) => e.type === 'wake_lock.released');
    expect(released.length).toBe(1);
    expect(released[0].payload).toEqual({ runId: 'run-6', reason: 'system' });
  });

  it('reacquires wake lock on visibilitychange and emits wake_lock.reacquired', async () => {
    const runId = 'run-7' as UUIDv7;
    await manager.acquire(runId);

    // Simulate system release (e.g., tab hidden)
    mockSentinel._fireRelease();
    expect(manager.isActive()).toBe(false);

    // Create fresh sentinel for reacquire
    const newSentinel = createMockSentinel();
    (navigator.wakeLock.request as ReturnType<typeof vi.fn>).mockResolvedValue(newSentinel);

    // Simulate tab becoming visible again
    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      writable: true,
      configurable: true,
    });
    for (const cb of visibilityListeners) cb();

    // Wait for async reacquire
    await vi.waitFor(() => {
      expect(manager.isActive()).toBe(true);
    });

    const reacquired = events.find((e) => e.type === 'wake_lock.reacquired');
    expect(reacquired).toBeDefined();
    expect(reacquired!.payload).toEqual({ runId: 'run-7' });
  });

  it('does not reacquire when no active runId is tracked', async () => {
    // Never acquired, just fire visibilitychange
    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      writable: true,
      configurable: true,
    });
    for (const cb of visibilityListeners) cb();

    // Give async a chance
    await new Promise((r) => setTimeout(r, 10));

    expect(manager.isActive()).toBe(false);
    expect(events.filter((e) => e.type === 'wake_lock.reacquired')).toHaveLength(0);
  });

  it('releases old lock when acquiring for a different run', async () => {
    const runId1 = 'run-8a' as UUIDv7;
    const runId2 = 'run-8b' as UUIDv7;
    await manager.acquire(runId1);

    const newSentinel = createMockSentinel();
    (navigator.wakeLock.request as ReturnType<typeof vi.fn>).mockResolvedValue(newSentinel);

    await manager.acquire(runId2);

    expect(mockSentinel.released).toBe(true);
    expect(manager.activeRunId()).toBe(runId2);

    const released = events.find((e) => e.type === 'wake_lock.released');
    expect(released).toBeDefined();
    expect(released!.payload).toEqual({ runId: 'run-8a', reason: 'explicit' });
  });

  it('dispose releases sentinel and cleans up', async () => {
    const runId = 'run-9' as UUIDv7;
    await manager.acquire(runId);

    manager.dispose();

    expect(mockSentinel.released).toBe(true);
    expect(manager.isActive()).toBe(false);
    expect(manager.activeRunId()).toBeNull();
  });
});
