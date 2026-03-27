import { describe, it, expect } from 'vitest';
import { createSystemExecuteCommandHandler } from '@/lib/tools/handlers/runtime/system-execute-command';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { UUIDv7 } from '@/types';

const ctx: ToolExecutionContext = {
  runId: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000003' as UUIDv7,
};

describe('system-execute-command', () => {
  it('executes command via bridge when capable', async () => {
    const handler = createSystemExecuteCommandHandler({
      executeSystemCommand: async (req) => {
        expect(req.command).toBe('echo');
        expect(req.args).toEqual(['hello']);
        expect(req.timeoutMs).toBe(300000);
        return { accepted: true as const, runId: 'run-002' };
      },
      isBridgeCapable: () => true,
    });

    const result = (await handler.execute({
      command: 'echo',
      args: ['hello'],
      reason: 'test',
      requestId: 'req-002',
    }, ctx)) as Record<string, unknown>;

    expect(result.accepted).toBe(true);
    expect(result.runId).toBe('run-002');
  });

  it('uses default timeout of 300000ms', async () => {
    const handler = createSystemExecuteCommandHandler({
      executeSystemCommand: async (req) => {
        expect(req.timeoutMs).toBe(300000);
        return { accepted: true as const, runId: 'run-003' };
      },
      isBridgeCapable: () => true,
    });

    await handler.execute({
      command: 'ls',
      args: [],
      reason: 'list',
      requestId: 'req-003',
    }, ctx);
  });

  it('returns error when bridge not capable', async () => {
    const handler = createSystemExecuteCommandHandler({
      executeSystemCommand: async () => { throw new Error('should not be called'); },
      isBridgeCapable: () => false,
    });

    const result = (await handler.execute({}, ctx)) as Record<string, unknown>;

    expect(result.error).toBe('Bridge with system_tools capability required');
  });
});
