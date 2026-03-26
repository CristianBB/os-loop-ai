import { describe, it, expect, beforeEach } from 'vitest';
import { createActiveRunsResource } from '@/lib/mcp-server/resources/active-runs-resource';
import {
  resetMcpServerIdCounter,
  makeMockRunManager,
  makeMockActiveRunHandle,
} from '../mcp-server-test-helpers';

describe('createActiveRunsResource', () => {
  beforeEach(() => {
    resetMcpServerIdCounter();
  });

  it('has correct URI and metadata', () => {
    const resource = createActiveRunsResource({ runManager: makeMockRunManager() });
    expect(resource.uri).toBe('runs://active');
    expect(resource.mimeType).toBe('application/json');
  });

  it('returns active runs as safe projection', async () => {
    const handle = makeMockActiveRunHandle({ status: 'running' });
    const runManager = makeMockRunManager([handle]);

    const resource = createActiveRunsResource({ runManager });
    const result = await resource.handler();

    const parsed = JSON.parse(result.contents[0].text);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].runId).toBe(handle.runId);
    expect(parsed[0].status).toBe('running');
  });

  it('strips eventBuffer and abortController from output', async () => {
    const handle = makeMockActiveRunHandle({ status: 'running' });
    handle.eventBuffer = [{ type: 'run.created' } as never];
    const runManager = makeMockRunManager([handle]);

    const resource = createActiveRunsResource({ runManager });
    const result = await resource.handler();

    const parsed = JSON.parse(result.contents[0].text);
    expect(parsed[0]).not.toHaveProperty('eventBuffer');
    expect(parsed[0]).not.toHaveProperty('abortController');
    expect(parsed[0]).not.toHaveProperty('bufferEvictedCount');
    expect(parsed[0]).not.toHaveProperty('pendingAssistantText');
  });

  it('returns empty array when no active runs', async () => {
    const runManager = makeMockRunManager([]);

    const resource = createActiveRunsResource({ runManager });
    const result = await resource.handler();
    const parsed = JSON.parse(result.contents[0].text);

    expect(parsed).toEqual([]);
  });
});
