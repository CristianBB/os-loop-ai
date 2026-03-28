import { describe, it, expect, vi } from 'vitest';
import { createSystemExecuteCommandHandler } from '@/lib/tools/handlers/runtime/system-execute-command';
import type { SystemExecuteCommandDeps } from '@/lib/tools/handlers/runtime/system-execute-command';
import type { BridgeSystemExecuteRequest } from '@/lib/bridge/contracts';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { UUIDv7 } from '@/types';
import { createExecutionSecretTracker } from '@/lib/secrets';

const ctx: ToolExecutionContext = {
  runId: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000003' as UUIDv7,
};

function makeAcceptedResponse(runId = 'run-002') {
  return { accepted: true as const, runId, decision: { source: 'whitelist', message: '' } };
}

function makeBaseDeps(overrides?: Partial<SystemExecuteCommandDeps>): SystemExecuteCommandDeps {
  return {
    executeSystemCommand: vi.fn(async () => makeAcceptedResponse()),
    isBridgeCapable: () => true,
    ...overrides,
  };
}

function makeDepsWithSecrets(
  secrets: Record<string, string>,
  overrides?: Partial<SystemExecuteCommandDeps>,
): SystemExecuteCommandDeps {
  return {
    ...makeBaseDeps(),
    decryptSecret: vi.fn(async (id: string) => {
      if (id in secrets) return secrets[id];
      throw new Error(`Secret not found: ${id}`);
    }),
    executionSecretTracker: createExecutionSecretTracker(),
    ...overrides,
  };
}

describe('system-execute-command', () => {
  it('executes command via bridge when capable', async () => {
    const handler = createSystemExecuteCommandHandler({
      executeSystemCommand: async (req) => {
        expect(req.command).toBe('echo');
        expect(req.args).toEqual(['hello']);
        expect(req.timeoutMs).toBe(300000);
        return makeAcceptedResponse();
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
        return makeAcceptedResponse();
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

describe('system-execute-command rejection recovery', () => {
  it('returns structured rejection data with reason code and message', async () => {
    const handler = createSystemExecuteCommandHandler({
      executeSystemCommand: async () => ({
        accepted: false as const,
        reason: { code: 'rejected_by_user' as const, message: 'User denied the command' },
      }),
      isBridgeCapable: () => true,
    });

    const result = (await handler.execute({
      command: 'rm',
      args: ['-rf', '/tmp/test'],
      reason: 'cleanup',
      requestId: 'req-rej-1',
    }, ctx)) as Record<string, unknown>;

    expect(result.accepted).toBe(false);
    expect(result.rejection).toEqual({
      code: 'rejected_by_user',
      message: 'User denied the command',
    });
  });

  it('returns bridge_policy_denied rejection with reason', async () => {
    const handler = createSystemExecuteCommandHandler({
      executeSystemCommand: async () => ({
        accepted: false as const,
        reason: { code: 'bridge_policy_denied' as const, message: 'Policy blocks this command category' },
      }),
      isBridgeCapable: () => true,
    });

    const result = (await handler.execute({
      command: 'sudo',
      args: ['reboot'],
      reason: 'restart',
      requestId: 'req-rej-2',
    }, ctx)) as Record<string, unknown>;

    expect(result.accepted).toBe(false);
    expect(result.rejection).toEqual({
      code: 'bridge_policy_denied',
      message: 'Policy blocks this command category',
    });
  });
});

describe('system-execute-command secret interpolation', () => {
  it('resolves placeholder in command field and populates template', async () => {
    let capturedReq: BridgeSystemExecuteRequest | null = null;
    const deps = makeDepsWithSecrets({ 'sec-1': 'my-secret-binary' }, {
      executeSystemCommand: vi.fn(async (req) => {
        capturedReq = req;
        return makeAcceptedResponse();
      }),
    });

    const handler = createSystemExecuteCommandHandler(deps);
    await handler.execute({
      command: '__OSL_SECRET[sec-1]__',
      args: ['--version'],
      reason: 'test',
      requestId: 'req-1',
    }, ctx);

    expect(capturedReq!.command).toBe('my-secret-binary');
    expect(capturedReq!.commandTemplate).toBe('__OSL_SECRET[sec-1]__');
  });

  it('resolves placeholder in args and populates argsTemplate', async () => {
    let capturedReq: BridgeSystemExecuteRequest | null = null;
    const deps = makeDepsWithSecrets({ tok: 'real-token' }, {
      executeSystemCommand: vi.fn(async (req) => {
        capturedReq = req;
        return makeAcceptedResponse();
      }),
    });

    const handler = createSystemExecuteCommandHandler(deps);
    await handler.execute({
      command: 'curl',
      args: ['-H', 'Authorization: Bearer __OSL_SECRET[tok]__'],
      reason: 'api call',
      requestId: 'req-2',
    }, ctx);

    expect(capturedReq!.args).toEqual(['-H', 'Authorization: Bearer real-token']);
    expect(capturedReq!.argsTemplate).toEqual(['-H', 'Authorization: Bearer __OSL_SECRET[tok]__']);
  });

  it('resolves placeholder in env and populates envTemplate', async () => {
    let capturedReq: BridgeSystemExecuteRequest | null = null;
    const deps = makeDepsWithSecrets({ key: 'secret-api-key' }, {
      executeSystemCommand: vi.fn(async (req) => {
        capturedReq = req;
        return makeAcceptedResponse();
      }),
    });

    const handler = createSystemExecuteCommandHandler(deps);
    await handler.execute({
      command: 'npm',
      args: ['publish'],
      env: { NPM_TOKEN: '__OSL_SECRET[key]__' },
      reason: 'publish',
      requestId: 'req-3',
    }, ctx);

    expect(capturedReq!.env).toEqual({ NPM_TOKEN: 'secret-api-key' });
    expect(capturedReq!.envTemplate).toEqual({ NPM_TOKEN: '__OSL_SECRET[key]__' });
  });

  it('resolves placeholder in workingDirectory', async () => {
    let capturedReq: BridgeSystemExecuteRequest | null = null;
    const deps = makeDepsWithSecrets({ dir: '/secret/path' }, {
      executeSystemCommand: vi.fn(async (req) => {
        capturedReq = req;
        return makeAcceptedResponse();
      }),
    });

    const handler = createSystemExecuteCommandHandler(deps);
    await handler.execute({
      command: 'ls',
      args: [],
      workingDirectory: '__OSL_SECRET[dir]__',
      reason: 'list',
      requestId: 'req-4',
    }, ctx);

    expect(capturedReq!.workingDirectory).toBe('/secret/path');
    expect(capturedReq!.workingDirectoryTemplate).toBe('__OSL_SECRET[dir]__');
  });

  it('does not populate template fields when no placeholders', async () => {
    let capturedReq: BridgeSystemExecuteRequest | null = null;
    const deps = makeDepsWithSecrets({}, {
      executeSystemCommand: vi.fn(async (req) => {
        capturedReq = req;
        return makeAcceptedResponse();
      }),
    });

    const handler = createSystemExecuteCommandHandler(deps);
    await handler.execute({
      command: 'echo',
      args: ['hi'],
      reason: 'test',
      requestId: 'req-5',
    }, ctx);

    expect(capturedReq!.commandTemplate).toBeUndefined();
    expect(capturedReq!.argsTemplate).toBeUndefined();
    expect(capturedReq!.envTemplate).toBeUndefined();
  });

  it('registers secrets in tracker on accepted response', async () => {
    const tracker = createExecutionSecretTracker();
    const deps = makeDepsWithSecrets({ s: 'val' }, {
      executeSystemCommand: vi.fn(async () => makeAcceptedResponse('run-X')),
      executionSecretTracker: tracker,
    });

    const handler = createSystemExecuteCommandHandler(deps);
    await handler.execute({
      command: 'cmd',
      args: ['__OSL_SECRET[s]__'],
      reason: 'test',
      requestId: 'req-6',
    }, ctx);

    const redCtx = tracker.getRedactionContext('run-X');
    expect(redCtx).not.toBeNull();
    expect(redCtx!.secrets.get('s')).toBe('val');
  });

  it('does not register secrets on rejected response', async () => {
    const tracker = createExecutionSecretTracker();
    const deps = makeDepsWithSecrets({ s: 'val' }, {
      executeSystemCommand: vi.fn(async () => ({
        accepted: false as const,
        reason: { code: 'rejected_by_user' as const, message: 'nope' },
      })),
      executionSecretTracker: tracker,
    });

    const handler = createSystemExecuteCommandHandler(deps);
    await handler.execute({
      command: 'cmd',
      args: ['__OSL_SECRET[s]__'],
      reason: 'test',
      requestId: 'req-7',
    }, ctx);

    expect(tracker.getRedactionContext('run-X')).toBeNull();
  });

  it('returns error when interpolation fails', async () => {
    const deps = makeDepsWithSecrets({}, {
      executeSystemCommand: vi.fn(async () => { throw new Error('should not be called'); }),
    });

    const handler = createSystemExecuteCommandHandler(deps);
    const result = (await handler.execute({
      command: '__OSL_SECRET[missing]__',
      args: [],
      reason: 'test',
      requestId: 'req-8',
    }, ctx)) as Record<string, unknown>;

    expect(result.error).toContain('Secret interpolation failed');
    expect(result.error).toContain('Secret not found: missing');
  });

  it('works without secret deps (backward compatible)', async () => {
    const handler = createSystemExecuteCommandHandler({
      executeSystemCommand: async () => makeAcceptedResponse(),
      isBridgeCapable: () => true,
    });

    const result = (await handler.execute({
      command: 'echo',
      args: ['test'],
      reason: 'test',
      requestId: 'req-9',
    }, ctx)) as Record<string, unknown>;

    expect(result.accepted).toBe(true);
  });
});
