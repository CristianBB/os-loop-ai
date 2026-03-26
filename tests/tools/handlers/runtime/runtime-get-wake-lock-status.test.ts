import { describe, it, expect, vi } from 'vitest';
import {
  createRuntimeGetWakeLockStatusHandler,
  RUNTIME_GET_WAKE_LOCK_STATUS_MANIFEST,
} from '@/lib/tools/handlers/runtime/runtime-get-wake-lock-status';
import type { UUIDv7 } from '@/types';

const context = {
  runId: '01942e8f-0000-7000-8000-000000000099' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000098' as UUIDv7,
  policySet: null,
};

describe('runtime_get_wake_lock_status tool', () => {
  it('has a valid manifest name', () => {
    expect(RUNTIME_GET_WAKE_LOCK_STATUS_MANIFEST.name).toBe('runtime_get_wake_lock_status');
  });

  it('returns active status with run ID', async () => {
    const handler = createRuntimeGetWakeLockStatusHandler({
      wakeLockManager: {
        isActive: vi.fn().mockReturnValue(true),
        activeRunId: vi
          .fn()
          .mockReturnValue('01942e8f-0000-7000-8000-000000000099' as UUIDv7),
      } as never,
    });

    const result = (await handler.execute({}, context)) as {
      active: boolean;
      activeRunId: string | null;
    };

    expect(result.active).toBe(true);
    expect(result.activeRunId).toBe('01942e8f-0000-7000-8000-000000000099');
  });

  it('returns inactive status', async () => {
    const handler = createRuntimeGetWakeLockStatusHandler({
      wakeLockManager: {
        isActive: vi.fn().mockReturnValue(false),
        activeRunId: vi.fn().mockReturnValue(null),
      } as never,
    });

    const result = (await handler.execute({}, context)) as {
      active: boolean;
      activeRunId: string | null;
    };

    expect(result.active).toBe(false);
    expect(result.activeRunId).toBeNull();
  });
});
