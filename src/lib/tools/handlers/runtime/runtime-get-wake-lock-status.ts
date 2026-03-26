import type { ToolManifest, UUIDv7 } from '@/types';
import type { ToolHandler, ToolExecutionContext } from '../../tool-handler';
import type { WakeLockManager } from '@/lib/capabilities/wake-lock/wake-lock-manager';

export interface RuntimeGetWakeLockStatusDeps {
  wakeLockManager: WakeLockManager;
}

export const RUNTIME_GET_WAKE_LOCK_STATUS_MANIFEST: ToolManifest = {
  id: '01942e8f-0000-7000-8000-000000000405' as UUIDv7,
  name: 'runtime_get_wake_lock_status',
  description:
    'Get the current wake lock status: whether a lock is active and which run holds it.',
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
      active: { type: 'boolean' },
      activeRunId: { type: ['string', 'null'] },
    },
    required: ['active', 'activeRunId'],
  },
  permissions: [],
  requiredBindings: [],
  networkRequirements: [],
};

export function createRuntimeGetWakeLockStatusHandler(
  deps: RuntimeGetWakeLockStatusDeps,
): ToolHandler {
  return {
    manifest: RUNTIME_GET_WAKE_LOCK_STATUS_MANIFEST,
    async execute(_args: Record<string, unknown>, _context: ToolExecutionContext): Promise<unknown> {
      return {
        active: deps.wakeLockManager.isActive(),
        activeRunId: deps.wakeLockManager.activeRunId(),
      };
    },
  };
}
