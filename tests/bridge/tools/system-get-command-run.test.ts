import { describe, it, expect } from 'vitest';
import { createSystemGetCommandRunHandler } from '@/lib/tools/handlers/runtime/system-get-command-run';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { UUIDv7 } from '@/types';
import type { BridgeCommandRunDetail } from '@/lib/bridge/contracts';
import { createExecutionSecretTracker } from '@/lib/secrets';

const ctx: ToolExecutionContext = {
  runId: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000003' as UUIDv7,
};

function makeRunDetail(overrides?: Partial<BridgeCommandRunDetail>): BridgeCommandRunDetail {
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
    ...overrides,
  };
}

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

describe('system-get-command-run secret redaction', () => {
  it('redacts stdout containing a tracked secret value', async () => {
    const tracker = createExecutionSecretTracker();
    tracker.registerSecrets('run-001', new Map([['tok', 'my-api-key']]));

    const handler = createSystemGetCommandRunHandler({
      getCommandRun: async () => makeRunDetail({ stdout: 'token=my-api-key\n' }),
      isBridgeCapable: () => true,
      executionSecretTracker: tracker,
    });

    const result = (await handler.execute({ runId: 'run-001' }, ctx)) as Record<string, unknown>;
    expect(result.stdout).toBe('token=__OSL_SECRET[tok]__\n');
  });

  it('redacts stderr containing a tracked secret value', async () => {
    const tracker = createExecutionSecretTracker();
    tracker.registerSecrets('run-001', new Map([['s', 'secret123']]));

    const handler = createSystemGetCommandRunHandler({
      getCommandRun: async () => makeRunDetail({ stderr: 'error: secret123 invalid' }),
      isBridgeCapable: () => true,
      executionSecretTracker: tracker,
    });

    const result = (await handler.execute({ runId: 'run-001' }, ctx)) as Record<string, unknown>;
    expect(result.stderr).toBe('error: __OSL_SECRET[s]__ invalid');
  });

  it('returns stdout/stderr unchanged when no secrets tracked', async () => {
    const tracker = createExecutionSecretTracker();
    const handler = createSystemGetCommandRunHandler({
      getCommandRun: async () => makeRunDetail({ stdout: 'safe output', stderr: 'safe err' }),
      isBridgeCapable: () => true,
      executionSecretTracker: tracker,
    });

    const result = (await handler.execute({ runId: 'run-001' }, ctx)) as Record<string, unknown>;
    expect(result.stdout).toBe('safe output');
    expect(result.stderr).toBe('safe err');
  });

  it('cleans up tracker on completed status', async () => {
    const tracker = createExecutionSecretTracker();
    tracker.registerSecrets('run-001', new Map([['s', 'v']]));

    const handler = createSystemGetCommandRunHandler({
      getCommandRun: async () => makeRunDetail({ status: 'completed' }),
      isBridgeCapable: () => true,
      executionSecretTracker: tracker,
    });

    await handler.execute({ runId: 'run-001' }, ctx);
    expect(tracker.getRedactionContext('run-001')).toBeNull();
  });

  it('does not clean up tracker while status is running', async () => {
    const tracker = createExecutionSecretTracker();
    tracker.registerSecrets('run-001', new Map([['s', 'v']]));

    const handler = createSystemGetCommandRunHandler({
      getCommandRun: async () => makeRunDetail({ status: 'running', finishedAt: null }),
      isBridgeCapable: () => true,
      executionSecretTracker: tracker,
    });

    await handler.execute({ runId: 'run-001' }, ctx);
    expect(tracker.getRedactionContext('run-001')).not.toBeNull();
  });

  it('redacts command field containing a tracked secret value', async () => {
    const tracker = createExecutionSecretTracker();
    tracker.registerSecrets('run-001', new Map([['tok', 'my-api-key']]));

    const handler = createSystemGetCommandRunHandler({
      getCommandRun: async () => makeRunDetail({
        command: { command: 'curl', args: ['-H', 'Authorization: Bearer my-api-key'] },
      }),
      isBridgeCapable: () => true,
      executionSecretTracker: tracker,
    });

    const result = (await handler.execute({ runId: 'run-001' }, ctx)) as Record<string, unknown>;
    const command = result.command as { command: string; args: string[] };
    expect(command.command).toBe('curl');
    expect(command.args).toEqual(['-H', 'Authorization: Bearer __OSL_SECRET[tok]__']);
  });

  it('redacts command name containing a tracked secret value', async () => {
    const tracker = createExecutionSecretTracker();
    tracker.registerSecrets('run-001', new Map([['bin', '/secret/path/binary']]));

    const handler = createSystemGetCommandRunHandler({
      getCommandRun: async () => makeRunDetail({
        command: { command: '/secret/path/binary', args: ['--version'] },
      }),
      isBridgeCapable: () => true,
      executionSecretTracker: tracker,
    });

    const result = (await handler.execute({ runId: 'run-001' }, ctx)) as Record<string, unknown>;
    const command = result.command as { command: string; args: string[] };
    expect(command.command).toBe('__OSL_SECRET[bin]__');
  });

  it('works without tracker (backward compatible)', async () => {
    const handler = createSystemGetCommandRunHandler({
      getCommandRun: async () => makeRunDetail({ stdout: 'output' }),
      isBridgeCapable: () => true,
    });

    const result = (await handler.execute({ runId: 'run-001' }, ctx)) as Record<string, unknown>;
    expect(result.stdout).toBe('output');
  });
});
