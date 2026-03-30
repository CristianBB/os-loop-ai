import { describe, it, expect, vi } from 'vitest';
import { createBridgeOpenAppHandler } from '@/lib/tools/handlers/runtime/bridge-open-app';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { UUIDv7 } from '@/types';

const ctx: ToolExecutionContext = {
  runId: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000003' as UUIDv7,
};

describe('bridge-open-app', () => {
  it('returns launched: true when launch succeeds', async () => {
    const launchBridge = vi.fn();
    const handler = createBridgeOpenAppHandler({ launchBridge });

    const result = await handler.execute({}, ctx);

    expect(result).toEqual({ launched: true });
    expect(launchBridge).toHaveBeenCalled();
  });

  it('returns launched: false when launch throws', async () => {
    const launchBridge = vi.fn(() => { throw new Error('protocol not available'); });
    const handler = createBridgeOpenAppHandler({ launchBridge });

    const result = await handler.execute({}, ctx);

    expect(result).toEqual({ launched: false });
  });
});
