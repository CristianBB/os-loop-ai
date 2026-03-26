import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { WakeLockManager } from '@/lib/capabilities/wake-lock/wake-lock-manager';

export interface DeviceReleaseWakeLockDeps {
  wakeLockManager: WakeLockManager;
}

export const DEVICE_RELEASE_WAKE_LOCK_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000302' as UUIDv7,
  name: 'device_release_wake_lock',
  description:
    'Release a previously acquired screen wake lock. Call this when a long-running operation completes and the device can safely sleep again.',
  version: '1.0.0',
  inputSchema: {
    type: 'object',
    properties: {},
    required: [],
    additionalProperties: false,
  },
  outputSchema: {
    type: 'object',
    properties: {
      released: { type: 'boolean' },
    },
    required: ['released'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createDeviceReleaseWakeLockHandler(
  deps: DeviceReleaseWakeLockDeps,
): ToolHandler {
  return {
    manifest: DEVICE_RELEASE_WAKE_LOCK_MANIFEST,
    async execute(
      _args: Record<string, unknown>,
      context: ToolExecutionContext,
    ): Promise<unknown> {
      await deps.wakeLockManager.release(context.runId, 'explicit');
      return { released: true };
    },
  };
}
