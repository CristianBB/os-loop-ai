import { describe, it, expect, vi } from 'vitest';
import {
  createMcpRequestAddServerHandler,
  MCP_REQUEST_ADD_SERVER_MANIFEST,
} from '@/lib/tools/handlers/runtime/mcp-request-add-server';
import type { UUIDv7, IsoDateString } from '@/types';

const context = {
  runId: '01942e8f-0000-7000-8000-000000000099' as UUIDv7,
  executionId: '01942e8f-0000-7000-8000-000000000098' as UUIDv7,
  policySet: null,
};

function createDeps() {
  return {
    eventBus: {
      subscribe: vi.fn(),
      subscribeAll: vi.fn(),
      emit: vi.fn(),
    },
    idGen: () => '01942e8f-0000-7000-8000-000000000001' as UUIDv7,
    tsGen: () => '2025-03-01T00:00:00.000Z' as IsoDateString,
  };
}

describe('mcp_request_add_server tool', () => {
  it('has a valid manifest name and id', () => {
    expect(MCP_REQUEST_ADD_SERVER_MANIFEST.name).toBe('mcp_request_add_server');
    expect(MCP_REQUEST_ADD_SERVER_MANIFEST.id).toBeTruthy();
  });

  it('emits mcp.server_addition_requested event with correct payload', async () => {
    const deps = createDeps();
    const handler = createMcpRequestAddServerHandler(deps);

    await handler.execute(
      {
        name: 'GitHub',
        url: 'https://mcp.github.com',
        transportType: 'streamable-http',
        reason: 'Need GitHub integration',
      },
      context,
    );

    expect(deps.eventBus.emit).toHaveBeenCalledOnce();
    expect(deps.eventBus.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'mcp.server_addition_requested',
        payload: {
          proposedName: 'GitHub',
          proposedUrl: 'https://mcp.github.com',
          proposedTransportType: 'streamable-http',
          reason: 'Need GitHub integration',
        },
      }),
    );
  });

  it('returns { requested: true, message: ... }', async () => {
    const deps = createDeps();
    const handler = createMcpRequestAddServerHandler(deps);

    const result = (await handler.execute(
      {
        name: 'Slack',
        url: 'https://mcp.slack.com',
        transportType: 'sse',
        reason: 'Need Slack notifications',
      },
      context,
    )) as { requested: boolean; message: string };

    expect(result.requested).toBe(true);
    expect(result.message).toEqual(expect.any(String));
  });

  it('uses context.runId in the event', async () => {
    const deps = createDeps();
    const handler = createMcpRequestAddServerHandler(deps);

    await handler.execute(
      {
        name: 'Test',
        url: 'https://test.example.com',
        transportType: 'streamable-http',
        reason: 'Testing',
      },
      context,
    );

    expect(deps.eventBus.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        runId: context.runId,
      }),
    );
  });
});
