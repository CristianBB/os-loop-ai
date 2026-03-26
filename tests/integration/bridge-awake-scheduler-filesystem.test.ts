import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  createBridgeHttpClient,
  type BridgeHttpClient,
} from '@/lib/bridge/client/bridge-http-client';
import { BridgeError, BRIDGE_AUTH_HEADER } from '@/lib/bridge/contracts';
import type {
  BridgeAwakeAcquireRequest,
  BridgeAwakeReleaseRequest,
  BridgeSchedulerTaskCreateRequest,
  BridgeSchedulerTaskUpdateRequest,
  BridgeFilesystemSelectRequest,
  BridgeFilesystemReadRequest,
  BridgeFilesystemWriteRequest,
} from '@/lib/bridge/contracts';

const TEST_TOKEN = 'cap-token-123';
const BASE_URL = 'http://127.0.0.1:46321/api/v1';

describe('Bridge Awake, Scheduler, and Filesystem Integration', () => {
  let originalFetch: typeof globalThis.fetch;
  let client: BridgeHttpClient;
  let capturedRequests: Array<{ url: string; method: string; headers: Record<string, string>; body: unknown }>;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    capturedRequests = [];
    client = createBridgeHttpClient({
      baseUrl: BASE_URL,
      getToken: () => TEST_TOKEN,
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  function mockFetch(responseBody: unknown, status = 200) {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      const headers: Record<string, string> = {};
      if (init?.headers) {
        for (const [k, v] of Object.entries(init.headers as Record<string, string>)) headers[k] = v;
      }
      capturedRequests.push({
        url,
        method: init?.method ?? 'GET',
        headers,
        body: init?.body ? JSON.parse(init.body as string) : undefined,
      });
      if (status === 204) return new Response(null, { status: 204 });
      return new Response(JSON.stringify(responseBody), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof globalThis.fetch;
  }

  // --- Awake ---

  describe('Awake', () => {
    it('acquires awake lock with correct route and payload', async () => {
      const resp = { lockId: 'lock-1', mode: 'display', granted: true };
      mockFetch(resp);

      const req: BridgeAwakeAcquireRequest = {
        mode: 'display',
        reason: 'Long-running analysis',
      };
      const result = await client.acquireAwake(req);

      expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/awake/acquire`);
      expect(capturedRequests[0].method).toBe('POST');
      expect(capturedRequests[0].headers[BRIDGE_AUTH_HEADER]).toBe(TEST_TOKEN);
      expect(capturedRequests[0].body).toEqual(req);
      expect(result).toEqual(resp);
    });

    it('releases awake lock with correct route', async () => {
      const resp = { released: true };
      mockFetch(resp);

      const req: BridgeAwakeReleaseRequest = { lockId: 'lock-1' };
      const result = await client.releaseAwake(req);

      expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/awake/release`);
      expect(capturedRequests[0].method).toBe('POST');
      expect(result).toEqual(resp);
    });

    it('gets awake status', async () => {
      const resp = { active: true, locks: [{ lockId: 'lock-1', mode: 'display' }] };
      mockFetch(resp);

      const result = await client.getAwakeStatus();

      expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/awake/status`);
      expect(capturedRequests[0].method).toBe('GET');
      expect(result).toEqual(resp);
    });
  });

  // --- Scheduler ---

  describe('Scheduler', () => {
    it('creates a scheduler task', async () => {
      const task = { id: 'task-1', name: 'Daily backup', schedule: '0 2 * * *' };
      mockFetch(task);

      const req: BridgeSchedulerTaskCreateRequest = {
        name: 'Daily backup',
        schedule: '0 2 * * *',
        action: { type: 'notification', message: 'Backup time' },
      };
      const result = await client.createSchedulerTask(req);

      expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/scheduler/tasks`);
      expect(capturedRequests[0].method).toBe('POST');
      expect(capturedRequests[0].body).toEqual(req);
      expect(result).toEqual(task);
    });

    it('lists scheduler tasks', async () => {
      const resp = { tasks: [{ id: 'task-1' }, { id: 'task-2' }] };
      mockFetch(resp);

      const result = await client.listSchedulerTasks();

      expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/scheduler/tasks`);
      expect(capturedRequests[0].method).toBe('GET');
      expect(result).toEqual(resp);
    });

    it('gets a single scheduler task with :taskId substitution', async () => {
      const task = { id: 'task-42', name: 'Report' };
      mockFetch(task);

      const result = await client.getSchedulerTask('task-42');

      expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/scheduler/tasks/task-42`);
      expect(capturedRequests[0].method).toBe('GET');
      expect(result).toEqual(task);
    });

    it('updates a scheduler task', async () => {
      const task = { id: 'task-42', name: 'Updated Report' };
      mockFetch(task);

      const req: BridgeSchedulerTaskUpdateRequest = { name: 'Updated Report' };
      await client.updateSchedulerTask('task-42', req);

      expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/scheduler/tasks/task-42`);
      expect(capturedRequests[0].method).toBe('PATCH');
    });

    it('deletes a scheduler task', async () => {
      mockFetch(null, 204);

      await client.deleteSchedulerTask('task-42');

      expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/scheduler/tasks/task-42`);
      expect(capturedRequests[0].method).toBe('DELETE');
    });
  });

  // --- Filesystem ---

  describe('Filesystem', () => {
    it('lists filesystem targets', async () => {
      const resp = { targets: [{ id: 'tgt-1', kind: 'directory', name: 'Downloads' }] };
      mockFetch(resp);

      const result = await client.listFilesystemTargets();

      expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/filesystem/targets`);
      expect(capturedRequests[0].method).toBe('GET');
      expect(result).toEqual(resp);
    });

    it('selects filesystem path', async () => {
      const resp = { target: { id: 'tgt-2', kind: 'file', name: 'report.pdf' } };
      mockFetch(resp);

      const req: BridgeFilesystemSelectRequest = {
        mode: 'file',
        title: 'Select a file',
      };
      const result = await client.selectFilesystem(req);

      expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/filesystem/select`);
      expect(capturedRequests[0].method).toBe('POST');
      expect(capturedRequests[0].body).toEqual(req);
      expect(result).toEqual(resp);
    });

    it('reads a file', async () => {
      const resp = { content: 'file contents', encoding: 'utf-8' };
      mockFetch(resp);

      const req: BridgeFilesystemReadRequest = {
        targetId: 'tgt-1',
        path: '/home/user/file.txt',
      };
      const result = await client.readFilesystem(req);

      expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/filesystem/read`);
      expect(capturedRequests[0].method).toBe('POST');
      expect(result).toEqual(resp);
    });

    it('writes a file', async () => {
      const resp = { success: true, bytesWritten: 42 };
      mockFetch(resp);

      const req: BridgeFilesystemWriteRequest = {
        targetId: 'tgt-1',
        path: '/home/user/out.txt',
        content: 'hello world',
        encoding: 'utf-8',
      };
      const result = await client.writeFilesystem(req);

      expect(capturedRequests[0].url).toBe(`${BASE_URL}/api/v1/filesystem/write`);
      expect(capturedRequests[0].method).toBe('POST');
      expect(result).toEqual(resp);
    });
  });

  // --- Auth errors ---

  it('throws SESSION_EXPIRED on 401 for any capability', async () => {
    globalThis.fetch = vi.fn(async () => {
      return new Response(JSON.stringify({ error: 'unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof globalThis.fetch;

    await expect(client.getAwakeStatus()).rejects.toThrow(BridgeError);
    await expect(client.listSchedulerTasks()).rejects.toThrow(BridgeError);
    await expect(client.listFilesystemTargets()).rejects.toThrow(BridgeError);

    try {
      await client.getAwakeStatus();
    } catch (e) {
      expect((e as BridgeError).code).toBe('SESSION_EXPIRED');
    }
  });
});
