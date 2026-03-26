import { describe, it, expect } from 'vitest';
import { createBridgeGetStatusHandler } from '@/lib/tools/handlers/runtime/bridge-get-status';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { UUIDv7 } from '@/types';
import { makeBridgeHealthResponse } from '../bridge-test-helpers';

const ctx: ToolExecutionContext = {
  runId: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000003' as UUIDv7,
};

describe('bridge-get-status', () => {
  it('returns status and capabilities when bridge is available', async () => {
    const health = makeBridgeHealthResponse();
    const handler = createBridgeGetStatusHandler({
      getBridgeStatus: () => 'available',
      getBridgeHealth: () => health,
      getCapabilities: () => ['mcp_proxy', 'filesystem', 'awake', 'scheduler'],
    });

    const result = await handler.execute({}, ctx);

    expect(result).toEqual({
      status: 'available',
      platform: 'macos',
      version: '1.0.0',
      capabilities: ['mcp_proxy', 'filesystem', 'awake', 'scheduler'],
    });
  });

  it('returns status with null platform/version when bridge is not available', async () => {
    const handler = createBridgeGetStatusHandler({
      getBridgeStatus: () => 'not_installed',
      getBridgeHealth: () => null,
      getCapabilities: () => [],
    });

    const result = await handler.execute({}, ctx);

    expect(result).toEqual({
      status: 'not_installed',
      platform: null,
      version: null,
      capabilities: [],
    });
  });
});
