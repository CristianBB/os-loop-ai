import { describe, it, expect } from 'vitest';
import { createSystemGetCommandRunHandler } from '@/lib/tools/handlers/runtime/system-get-command-run';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { UUIDv7 } from '@/types';

const ctx: ToolExecutionContext = {
  runId: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000003' as UUIDv7,
};

describe('system-get-command-run', () => {
  it('returns command run detail from bridge when capable', async () => {
    const handler = createSystemGetCommandRunHandler({
      getCommandRun: async (runId) => {
        expect(runId).toBe('run-001');
        return {
          runId: 'run-001',
          kind: 'command' as const,
          status: 'completed' as const,
          startedAt: '2026-03-26T12:00:00Z',
          finishedAt: '2026-03-26T12:00:01Z',
          requestId: 'req-001',
          command: { command: 'echo', args: ['hello'] },
          exitCode: 0,
          stdout: 'hello\n',
          stderr: '',
          toolId: null,
        };
      },
      isBridgeCapable: () => true,
    });

    const result = (await handler.execute({ runId: 'run-001' }, ctx)) as Record<string, unknown>;

    expect(result.runId).toBe('run-001');
    expect(result.stdout).toBe('hello\n');
    expect(result.exitCode).toBe(0);
  });

  it('returns error when bridge not capable', async () => {
    const handler = createSystemGetCommandRunHandler({
      getCommandRun: async () => { throw new Error('should not be called'); },
      isBridgeCapable: () => false,
    });

    const result = (await handler.execute({ runId: 'run-001' }, ctx)) as Record<string, unknown>;

    expect(result.error).toBe('Bridge with system_tools capability required');
  });
});
