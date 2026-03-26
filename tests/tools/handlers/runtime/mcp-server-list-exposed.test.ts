import { describe, it, expect, vi } from 'vitest';
import {
  createMcpServerListExposedHandler,
  MCP_SERVER_LIST_EXPOSED_MANIFEST,
} from '@/lib/tools/handlers/runtime/mcp-server-list-exposed';
import type { UUIDv7 } from '@/types';

const context = {
  runId: '01942e8f-0000-7000-8000-000000000099' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000098' as UUIDv7,
  policySet: null,
};

describe('mcp_server_list_exposed tool', () => {
  it('has a valid manifest name', () => {
    expect(MCP_SERVER_LIST_EXPOSED_MANIFEST.name).toBe('mcp_server_list_exposed');
  });

  it('returns config when exists', async () => {
    const handler = createMcpServerListExposedHandler({
      exposureConfigRepo: {
        getActive: vi.fn().mockResolvedValue({
          allowedToolNames: ['create_issue', 'list_repos'],
          allowedResourceUris: ['github://repos'],
        }),
      } as never,
    });

    const result = (await handler.execute({}, context)) as Record<string, unknown>;

    expect(result.configured).toBe(true);
    expect(result.allowedToolNames).toEqual(['create_issue', 'list_repos']);
    expect(result.allowedResourceUris).toEqual(['github://repos']);
  });

  it('returns configured: false when no config', async () => {
    const handler = createMcpServerListExposedHandler({
      exposureConfigRepo: {
        getActive: vi.fn().mockResolvedValue(null),
      } as never,
    });

    const result = (await handler.execute({}, context)) as Record<string, unknown>;

    expect(result.configured).toBe(false);
    expect(result.allowedToolNames).toEqual([]);
    expect(result.allowedResourceUris).toEqual([]);
  });
});
