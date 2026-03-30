import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { HttpSyncRemoteAdapter, NullSyncRemoteAdapter } from '@/lib/sync/sync-adapter';
import { makeSyncRemoteRecord, makeDeviceRecord } from './sync-test-helpers';
import type { IsoDateString, UUIDv7 } from '@/types';

const BASE_URL = 'http://localhost:3000';

const server = setupServer();

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe('HttpSyncRemoteAdapter', () => {
  const adapter = new HttpSyncRemoteAdapter(BASE_URL, () => 'test-session-token');

  describe('pull', () => {
    it('sends correct request and parses response', async () => {
      const record = makeSyncRemoteRecord({ entityType: 'conversations' });

      server.use(
        http.post(`${BASE_URL}/api/sync`, async ({ request }) => {
          const body = (await request.json()) as any;
          expect(body.action).toBe('pull');
          expect(body.payload.deviceId).toBeDefined();
          return HttpResponse.json({
            records: [record],
            serverVersion: 5,
          });
        }),
      );

      const response = await adapter.pull({
        deviceId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
        lastSyncVersion: 3,
        entityTypes: ['conversations'],
      });

      expect(response.records).toHaveLength(1);
      expect(response.serverVersion).toBe(5);
    });
  });

  describe('push', () => {
    it('sends records and handles response with conflicts', async () => {
      const localRecord = makeSyncRemoteRecord({ entityType: 'messages' });
      const remoteRecord = makeSyncRemoteRecord({ entityType: 'messages' });

      server.use(
        http.post(`${BASE_URL}/api/sync`, async ({ request }) => {
          const body = (await request.json()) as any;
          expect(body.action).toBe('push');
          return HttpResponse.json({
            accepted: 0,
            conflicts: [
              {
                entityType: 'messages',
                entityId: localRecord.entityId,
                localVersion: localRecord,
                remoteVersion: remoteRecord,
                resolution: 'remote_wins',
              },
            ],
            serverVersion: 6,
          });
        }),
      );

      const response = await adapter.push({
        deviceId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
        records: [localRecord],
      });

      expect(response.conflicts).toHaveLength(1);
      expect(response.serverVersion).toBe(6);
    });
  });

  describe('registerDevice', () => {
    it('POSTs to /api/account/devices', async () => {
      const device = makeDeviceRecord({ deviceName: 'Test Device' });

      server.use(
        http.post(`${BASE_URL}/api/account/devices`, async ({ request }) => {
          const body = (await request.json()) as any;
          expect(body.deviceName).toBe('Test Device');
          return HttpResponse.json(device);
        }),
      );

      const result = await adapter.registerDevice('Test Device');
      expect(result.deviceName).toBe('Test Device');
    });
  });

  describe('error handling', () => {
    it('throws on 401 response', async () => {
      server.use(
        http.post(`${BASE_URL}/api/sync`, () => {
          return new HttpResponse(null, { status: 401 });
        }),
      );

      await expect(
        adapter.pull({
          deviceId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
          lastSyncVersion: 0,
          entityTypes: ['conversations'],
        }),
      ).rejects.toThrow(/401|unauthorized/i);
    });

    it('throws on 500 response', async () => {
      server.use(
        http.post(`${BASE_URL}/api/sync`, () => {
          return new HttpResponse(null, { status: 500 });
        }),
      );

      await expect(
        adapter.pull({
          deviceId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
          lastSyncVersion: 0,
          entityTypes: ['conversations'],
        }),
      ).rejects.toThrow(/500|server error/i);
    });

    it('throws on network error', async () => {
      server.use(
        http.post(`${BASE_URL}/api/sync`, () => {
          return HttpResponse.error();
        }),
      );

      await expect(
        adapter.pull({
          deviceId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
          lastSyncVersion: 0,
          entityTypes: ['conversations'],
        }),
      ).rejects.toThrow();
    });
  });
});

describe('NullSyncRemoteAdapter', () => {
  const adapter = new NullSyncRemoteAdapter();

  it('throws on pull', async () => {
    await expect(
      adapter.pull({
        deviceId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
        lastSyncVersion: 0,
        entityTypes: ['conversations'],
      }),
    ).rejects.toThrow(/sync is not enabled/i);
  });

  it('throws on push', async () => {
    await expect(
      adapter.push({
        deviceId: '01942e8f-8e3a-7000-8000-000000000001' as UUIDv7,
        records: [],
      }),
    ).rejects.toThrow(/sync is not enabled/i);
  });

  it('throws on registerDevice', async () => {
    await expect(adapter.registerDevice('test')).rejects.toThrow(/sync is not enabled/i);
  });

  it('throws on updateDeviceHeartbeat', async () => {
    await expect(
      adapter.updateDeviceHeartbeat('01942e8f-8e3a-7000-8000-000000000001' as UUIDv7),
    ).rejects.toThrow(/sync is not enabled/i);
  });

  it('throws on getDevices', async () => {
    await expect(adapter.getDevices()).rejects.toThrow(/sync is not enabled/i);
  });

  it('throws on removeDevice', async () => {
    await expect(
      adapter.removeDevice('01942e8f-8e3a-7000-8000-000000000001' as UUIDv7),
    ).rejects.toThrow(/sync is not enabled/i);
  });
});
