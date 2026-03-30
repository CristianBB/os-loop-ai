import { describe, it, expect } from 'vitest';
import { createSystemListCommandRunsHandler } from '@/lib/tools/handlers/runtime/system-list-command-runs';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { UUIDv7 } from '@/types';

const ctx: ToolExecutionContext = {
  runId: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000003' as UUIDv7,
};

describe('system-list-command-runs', () => {
  it('returns command runs from bridge when capable', async () => {
    const handler = createSystemListCommandRunsHandler({
      listCommandRuns: async () => ({
        runs: [{
          runId: 'run-001',
          kind: 'command' as const,
          status: 'completed' as const,
          startedAt: '2026-03-26T12:00:00Z',
          finishedAt: '2026-03-26T12:00:01Z',
          requestId: 'req-001',
          summary: { command: 'ls', toolId: null },
        }],
      }),
      isBridgeCapable: () => true,
    });

    const result = (await handler.execute({}, ctx)) as Record<string, unknown>;

    expect((result.runs as unknown[]).length).toBe(1);
  });

  it('returns error when bridge not capable', async () => {
    const handler = createSystemListCommandRunsHandler({
      listCommandRuns: async () => { throw new Error('should not be called'); },
      isBridgeCapable: () => false,
    });

    const result = (await handler.execute({}, ctx)) as Record<string, unknown>;

    expect(result.error).toBe('Bridge with system_tools capability required');
  });
});
