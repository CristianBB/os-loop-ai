import { describe, it, expect, beforeEach } from 'vitest';
import { createGetRunStatusTool } from '@/lib/mcp-server/tools/get-run-status-tool';
import {
  makeMcpServerId,
  resetMcpServerIdCounter,
  makeMockRunManager,
  makeMockActiveRunHandle,
} from '../mcp-server-test-helpers';

describe('createGetRunStatusTool', () => {
  beforeEach(() => {
    resetMcpServerIdCounter();
  });

  it('returns tool with correct name', () => {
    const tool = createGetRunStatusTool({ runManager: makeMockRunManager() });
    expect(tool.name).toBe('osloop.get_run_status');
  });

  it('returns specific run status when runId provided', async () => {
    const runId = makeMcpServerId();
    const sessionId = makeMcpServerId();
    const handle = makeMockActiveRunHandle({ runId, sessionId, status: 'running' });
    const runManager = makeMockRunManager([handle]);

    const tool = createGetRunStatusTool({ runManager });
    const result = await tool.handler({ runId });

    const parsed = JSON.parse(result.content[0].text!);
    expect(parsed.runId).toBe(runId);
    expect(parsed.sessionId).toBe(sessionId);
    expect(parsed.status).toBe('running');
  });

  it('returns all active runs when no runId', async () => {
    const handle1 = makeMockActiveRunHandle({ status: 'running' });
    const handle2 = makeMockActiveRunHandle({ status: 'waiting_tool' });
    const runManager = makeMockRunManager([handle1, handle2]);

    const tool = createGetRunStatusTool({ runManager });
    const result = await tool.handler({});

    const parsed = JSON.parse(result.content[0].text!);
    expect(parsed.runs).toHaveLength(2);
    expect(parsed.runs[0].status).toBe('running');
    expect(parsed.runs[1].status).toBe('waiting_tool');
  });

  it('returns null for non-existent runId', async () => {
    const runManager = makeMockRunManager([]);

    const tool = createGetRunStatusTool({ runManager });
    const result = await tool.handler({ runId: makeMcpServerId() });

    const parsed = JSON.parse(result.content[0].text!);
    expect(parsed).toBeNull();
  });

  it('strips eventBuffer and abortController from output', async () => {
    const handle = makeMockActiveRunHandle({ status: 'running' });
    handle.eventBuffer = [{ type: 'run.created' } as never];
    const runManager = makeMockRunManager([handle]);

    const tool = createGetRunStatusTool({ runManager });
    const result = await tool.handler({ runId: handle.runId });

    const parsed = JSON.parse(result.content[0].text!);
    expect(parsed).not.toHaveProperty('eventBuffer');
    expect(parsed).not.toHaveProperty('abortController');
    expect(parsed).not.toHaveProperty('bufferEvictedCount');
  });

  it('strips eventBuffer from all runs in list response', async () => {
    const handle = makeMockActiveRunHandle({ status: 'running' });
    handle.eventBuffer = [{ type: 'run.created' } as never];
    const runManager = makeMockRunManager([handle]);

    const tool = createGetRunStatusTool({ runManager });
    const result = await tool.handler({});

    const parsed = JSON.parse(result.content[0].text!);
    expect(parsed.runs[0]).not.toHaveProperty('eventBuffer');
    expect(parsed.runs[0]).not.toHaveProperty('abortController');
  });
});
