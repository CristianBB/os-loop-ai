import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { WakeLockManager } from '@/lib/capabilities/wake-lock/wake-lock-manager';

export interface DeviceRequestWakeLockDeps {
  wakeLockManager: WakeLockManager;
}

export const DEVICE_REQUEST_WAKE_LOCK_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-004000000001' as UUIDv7,
  name: 'device_request_wake_lock',
  description:
    'Request a screen wake lock to prevent the device from sleeping during a long-running operation. Returns whether the lock was successfully acquired. Use this when you expect a task to take a long time.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {
      reason: {
        type: 'string',
        description: 'Why the wake lock is needed',
      },
    },
    required: ['reason'],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      acquired: { type: 'boolean' },
      error: { type: 'string' },
    },
    required: ['acquired'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createDeviceRequestWakeLockHandler(
  deps: DeviceRequestWakeLockDeps,
): ToolHandler {
  return {
    manifest: DEVICE_REQUEST_WAKE_LOCK_MANIFEST,
    async execute(
      _args: Record<string, unknown>,
      context: ToolExecutionContext,
    ): Promise<unknown> {
      const acquired = await deps.wakeLockManager.acquire(context.runId);
      if (acquired) {
        return { acquired: true };
      }
      return {
        acquired: false,
        error:
          'Wake lock could not be acquired. The task will continue but the device may sleep.',
      };
    },
  };
}
