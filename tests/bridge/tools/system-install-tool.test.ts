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
        return { accepted: true as const, runId: 'run-001' };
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
});
