import { describe, it, expect, vi } from 'vitest';
import type { UUIDv7 } from '@/types';
import type { WakeLockManager } from '@/lib/capabilities/wake-lock/wake-lock-manager';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';
import { createDeviceRequestWakeLockHandler } from '@/lib/tools/handlers/runtime/device-request-wake-lock';
import { createDeviceReleaseWakeLockHandler } from '@/lib/tools/handlers/runtime/device-release-wake-lock';

function createMockWakeLockManager(overrides: Partial<WakeLockManager> = {}): WakeLockManager {
  return {
    acquire: vi.fn().mockResolvedValue(true),
    release: vi.fn().mockResolvedValue(undefined),
    isActive: vi.fn().mockReturnValue(false),
    activeRunId: vi.fn().mockReturnValue(null),
    dispose: vi.fn(),
    ...overrides,
  };
}

function createMockContext(runId: string = 'run-1'): ToolExecutionContext {
  return {
    runId: runId as UUIDv7,
    executionId: 'exec-1' as UUIDv7,
    policySet: null,
  };
}

describe('device_request_wake_lock', () => {
  it('has a valid manifest', () => {
    const manager = createMockWakeLockManager();
    const handler = createDeviceRequestWakeLockHandler({ wakeLockManager: manager });

    expect(handler.manifest.name).toBe('device_request_wake_lock');
    expect(handler.manifest.inputSchema.properties).toHaveProperty('reason');
    expect(handler.manifest.outputSchema.properties).toHaveProperty('acquired');
  });

  it('acquires wake lock and returns success', async () => {
    const manager = createMockWakeLockManager();
    const handler = createDeviceRequestWakeLockHandler({ wakeLockManager: manager });
    const ctx = createMockContext();

    const result = await handler.execute({ reason: 'Long data processing task' }, ctx);

    expect(manager.acquire).toHaveBeenCalledWith('run-1');
    expect(result).toEqual({ acquired: true });
  });

  it('returns failure when wake lock cannot be acquired', async () => {
    const manager = createMockWakeLockManager({
      acquire: vi.fn().mockResolvedValue(false),
    });
    const handler = createDeviceRequestWakeLockHandler({ wakeLockManager: manager });
    const ctx = createMockContext();

    const result = await handler.execute({ reason: 'test' }, ctx);

    expect(result).toEqual({
      acquired: false,
      error: 'Wake lock could not be acquired. The task will continue but the device may sleep.',
    });
  });
});

describe('device_release_wake_lock', () => {
  it('has a valid manifest', () => {
    const manager = createMockWakeLockManager();
    const handler = createDeviceReleaseWakeLockHandler({ wakeLockManager: manager });

    expect(handler.manifest.name).toBe('device_release_wake_lock');
    expect(handler.manifest.outputSchema.properties).toHaveProperty('released');
  });

  it('releases wake lock and returns success', async () => {
    const manager = createMockWakeLockManager();
    const handler = createDeviceReleaseWakeLockHandler({ wakeLockManager: manager });
    const ctx = createMockContext();

    const result = await handler.execute({}, ctx);

    expect(manager.release).toHaveBeenCalledWith('run-1', 'explicit');
    expect(result).toEqual({ released: true });
  });
});
