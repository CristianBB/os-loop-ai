import { describe, it, expect } from 'vitest';
import { createSystemTerminateCommandRunHandler } from '@/lib/tools/handlers/runtime/system-terminate-command-run';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { UUIDv7 } from '@/types';

const ctx: ToolExecutionContext = {
  runId: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000003' as UUIDv7,
};

describe('system-terminate-command-run', () => {
  it('terminates command run via bridge when capable', async () => {
    const handler = createSystemTerminateCommandRunHandler({
      terminateCommandRun: async (runId) => {
        expect(runId).toBe('run-001');
        return { terminated: true as const };
      },
      isBridgeCapable: () => true,
    });

    const result = (await handler.execute({ runId: 'run-001' }, ctx)) as Record<string, unknown>;

    expect(result.terminated).toBe(true);
  });

  it('returns error when bridge not capable', async () => {
    const handler = createSystemTerminateCommandRunHandler({
      terminateCommandRun: async () => { throw new Error('should not be called'); },
      isBridgeCapable: () => false,
    });

    const result = (await handler.execute({ runId: 'run-001' }, ctx)) as Record<string, unknown>;

    expect(result.error).toBe('Bridge with system_tools capability required');
  });
});
