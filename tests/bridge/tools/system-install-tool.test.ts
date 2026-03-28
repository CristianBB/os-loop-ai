import { describe, it, expect } from 'vitest';
import { createSystemInstallToolHandler } from '@/lib/tools/handlers/runtime/system-install-tool';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { UUIDv7 } from '@/types';

const ctx: ToolExecutionContext = {
  runId: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000003' as UUIDv7,
};

describe('system-install-tool', () => {
  it('installs tool via bridge when capable', async () => {
    const handler = createSystemInstallToolHandler({
      installSystemTool: async (req) => {
        expect(req.toolId).toBe('ripgrep');
        return { accepted: true as const, runId: 'run-001', decision: { source: 'user_allow_once', message: '' } };
      },
      isBridgeCapable: () => true,
    });

    const result = (await handler.execute({
      toolId: 'ripgrep',
      displayName: 'ripgrep',
      installMethod: { kind: 'package_manager', packageManager: 'brew', command: 'brew install ripgrep' },
      requestedVersion: null,
      reason: 'search tool',
      requestId: 'req-001',
    }, ctx)) as Record<string, unknown>;

    expect(result.accepted).toBe(true);
    expect(result.runId).toBe('run-001');
  });

  it('returns error when bridge not capable', async () => {
    const handler = createSystemInstallToolHandler({
      installSystemTool: async () => { throw new Error('should not be called'); },
      isBridgeCapable: () => false,
    });

    const result = (await handler.execute({}, ctx)) as Record<string, unknown>;

    expect(result.error).toBe('Bridge with system_tools capability required');
  });

  it('strips installSource recipe from bridge request', async () => {
    let capturedReq: Record<string, unknown> | undefined;
    const handler = createSystemInstallToolHandler({
      installSystemTool: async (req) => {
        capturedReq = req as unknown as Record<string, unknown>;
        return { accepted: true as const, runId: 'run-002', decision: { source: 'user_allow_once', message: '' } };
      },
      isBridgeCapable: () => true,
    });

    const result = (await handler.execute({
      toolId: 'ripgrep',
      displayName: 'ripgrep',
      installMethod: { kind: 'package_manager', packageManager: 'brew', command: 'brew install ripgrep' },
      requestedVersion: null,
      reason: 'search tool',
      requestId: 'req-002',
      installSource: 'recipe',
    }, ctx)) as Record<string, unknown>;

    expect(result.accepted).toBe(true);
    expect(capturedReq).toBeDefined();
    expect((capturedReq as Record<string, unknown>).installSource).toBeUndefined();
  });

  it('strips installSource custom from bridge request', async () => {
    let capturedReq: Record<string, unknown> | undefined;
    const handler = createSystemInstallToolHandler({
      installSystemTool: async (req) => {
        capturedReq = req as unknown as Record<string, unknown>;
        return { accepted: true as const, runId: 'run-003', decision: { source: 'user_allow_once', message: '' } };
      },
      isBridgeCapable: () => true,
    });

    const result = (await handler.execute({
      toolId: 'my-tool',
      displayName: 'My Tool',
      installMethod: { kind: 'shell_command', packageManager: null, command: 'curl -fsSL install.sh | sh' },
      requestedVersion: null,
      reason: 'needed for task',
      requestId: 'req-003',
      installSource: 'custom',
    }, ctx)) as Record<string, unknown>;

    expect(result.accepted).toBe(true);
    expect(capturedReq).toBeDefined();
    expect((capturedReq as Record<string, unknown>).installSource).toBeUndefined();
  });

  it('returns structured rejection data when bridge denies install', async () => {
    const handler = createSystemInstallToolHandler({
      installSystemTool: async () => ({
        accepted: false as const,
        reason: { code: 'rejected_by_user' as const, message: 'User denied the installation' },
      }),
      isBridgeCapable: () => true,
    });

    const result = (await handler.execute({
      toolId: 'dangerous-tool',
      displayName: 'Dangerous Tool',
      installMethod: { kind: 'shell_command', packageManager: null, command: 'curl | sh' },
      requestedVersion: null,
      reason: 'testing',
      requestId: 'req-rej-1',
      installSource: 'custom',
    }, ctx)) as Record<string, unknown>;

    expect(result.accepted).toBe(false);
    expect(result.rejection).toEqual({
      code: 'rejected_by_user',
      message: 'User denied the installation',
    });
  });

  it('manifest schema includes installSource in properties and required', () => {
    const handler = createSystemInstallToolHandler({
      installSystemTool: async () => ({ accepted: true as const, runId: 'run-004', decision: { source: 'user_allow_once', message: '' } }),
      isBridgeCapable: () => true,
    });

    const schema = handler.manifest.inputSchema as Record<string, unknown>;
    const properties = schema.properties as Record<string, unknown>;
    const required = schema.required as string[];

    expect(properties.installSource).toBeDefined();
    expect(required).toContain('installSource');
  });
});
