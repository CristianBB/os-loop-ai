import { describe, it, expect } from 'vitest';
import { createBridgeGetCapabilitiesHandler } from '@/lib/tools/handlers/runtime/bridge-get-capabilities';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { UUIDv7 } from '@/types';

const ctx: ToolExecutionContext = {
  runId: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000003' as UUIDv7,
};

describe('bridge-get-capabilities', () => {
  it('returns available capabilities', async () => {
    const handler = createBridgeGetCapabilitiesHandler({
      getCapabilities: () => ['mcp_proxy', 'awake', 'filesystem'],
    });

    const result = await handler.execute({}, ctx);

    expect(result).toEqual({
      capabilities: ['mcp_proxy', 'awake', 'filesystem'],
    });
  });

  it('returns empty array when no capabilities', async () => {
    const handler = createBridgeGetCapabilitiesHandler({
      getCapabilities: () => [],
    });

    const result = await handler.execute({}, ctx);

    expect(result).toEqual({ capabilities: [] });
  });
});
