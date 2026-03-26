import { describe, it, expect } from 'vitest';
import type { UUIDv7 } from '@/types';
import type { BridgeStatus, BridgeCapabilityName } from '@/lib/bridge/contracts';
import {
  createBridgeGetRecommendationForTaskHandler,
  type BridgeGetRecommendationForTaskDeps,
} from '@/lib/tools/handlers/runtime/bridge-get-recommendation-for-task';

const context = { runId: 'run-1' as UUIDv7, executionId: 'exec-1' as UUIDv7, policySet: null };

function makeDeps(overrides: Partial<BridgeGetRecommendationForTaskDeps> = {}): BridgeGetRecommendationForTaskDeps {
  return {
    getBridgeStatus: () => 'unknown' as BridgeStatus,
    getBridgeConnected: () => false,
    getBridgeCapabilities: () => [] as readonly BridgeCapabilityName[],
    getMcpServersWithIncompatibility: () => [],
    getFilesystemHandleCount: () => 0,
    ...overrides,
  };
}

describe('bridge_get_recommendation_for_task', () => {
  it('returns required when MCP servers are incompatible and bridge not connected', async () => {
    const handler = createBridgeGetRecommendationForTaskHandler(makeDeps({
      getBridgeStatus: () => 'not_installed',
      getBridgeConnected: () => false,
      getMcpServersWithIncompatibility: () => ['srv-stdio'],
    }));

    const result = await handler.execute(
      { requiresFilesystem: false, requiresSchedulerPersistence: false, isLongRunning: false },
      context,
    ) as Record<string, unknown>;

    expect(result.level).toBe('required');
    expect(result.bridgeConnected).toBe(false);
  });

  it('returns recommended for long-running task without bridge', async () => {
    const handler = createBridgeGetRecommendationForTaskHandler(makeDeps({
      getBridgeConnected: () => false,
    }));

    const result = await handler.execute(
      { requiresFilesystem: false, requiresSchedulerPersistence: false, isLongRunning: true },
      context,
    ) as Record<string, unknown>;

    expect(result.level).toBe('recommended');
  });

  it('returns optional when bridge already connected and handling everything', async () => {
    const handler = createBridgeGetRecommendationForTaskHandler(makeDeps({
      getBridgeStatus: () => 'available',
      getBridgeConnected: () => true,
      getBridgeCapabilities: () => ['mcp_proxy', 'filesystem', 'awake', 'scheduler'],
      getMcpServersWithIncompatibility: () => ['srv-stdio'],
    }));

    const result = await handler.execute(
      { requiresFilesystem: false, requiresSchedulerPersistence: false, isLongRunning: false },
      context,
    ) as Record<string, unknown>;

    expect(result.level).toBe('optional');
    expect(result.bridgeConnected).toBe(true);
  });

  it('returns optional for simple task with no special needs', async () => {
    const handler = createBridgeGetRecommendationForTaskHandler(makeDeps());

    const result = await handler.execute(
      { requiresFilesystem: false, requiresSchedulerPersistence: false, isLongRunning: false },
      context,
    ) as Record<string, unknown>;

    expect(result.level).toBe('optional');
  });
});
