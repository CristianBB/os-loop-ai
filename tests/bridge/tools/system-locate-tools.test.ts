import { describe, it, expect } from 'vitest';
import { createSystemLocateToolsHandler } from '@/lib/tools/handlers/runtime/system-locate-tools';
import type { ToolExecutionContext } from '@/lib/tools/tool-handler';
import type { UUIDv7 } from '@/types';
import { makeBridgeSystemToolEntry } from '../bridge-test-helpers';

const ctx: ToolExecutionContext = {
  runId: '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000003' as UUIDv7,
};

describe('system-locate-tools', () => {
  it('locates tools via bridge when capable', async () => {
    const tools = [makeBridgeSystemToolEntry({ id: 'git' }), makeBridgeSystemToolEntry({ id: 'node', displayName: 'Node.js', status: 'not_installed', version: null, path: null })];
    const handler = createSystemLocateToolsHandler({
      locateSystemTools: async (req) => {
        expect(req.toolNames).toEqual(['git', 'node']);
        return { tools };
      },
      isBridgeCapable: () => true,
    });

    const result = (await handler.execute({ toolNames: ['git', 'node'] }, ctx)) as Record<string, unknown>;

    expect((result.tools as unknown[]).length).toBe(2);
  });

  it('returns error when bridge not capable', async () => {
    const handler = createSystemLocateToolsHandler({
      locateSystemTools: async () => { throw new Error('should not be called'); },
      isBridgeCapable: () => false,
    });

    const result = (await handler.execute({ toolNames: ['git'] }, ctx)) as Record<string, unknown>;

    expect(result.error).toBe('Bridge with system_tools capability required');
  });
});
