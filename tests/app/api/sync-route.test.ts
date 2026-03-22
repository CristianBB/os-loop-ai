import { describe, it, expect, vi, beforeEach } from 'vitest';

// Mock next-auth before importing the route
vi.mock('next-auth', () => ({
  default: vi.fn(),
  getServerSession: vi.fn(),
}));

vi.mock('@/app/api/auth/[...nextauth]/auth-options', () => ({
  authOptions: {},
}));

vi.mock('@/app/api/_lib/supabase-client', () => {
  const mockFrom = vi.fn();
  return {
    getSupabaseClient: () => ({
      from: mockFrom,
    }),
    __mockFrom: mockFrom,
  };
});

import { getServerSession } from 'next-auth';
import { POST } from '@/app/api/sync/route';
import type { SyncPullRequest, SyncPushRequest } from '@/types';

const mockedGetServerSession = vi.mocked(getServerSession);

// Access the mock from supabase-client
async function getMockFrom() {
  const mod = await import('@/app/api/_lib/supabase-client');
  return (mod as any).__mockFrom;
}

describe('POST /api/sync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when not authenticated', async () => {
    mockedGetServerSession.mockResolvedValue(null);

    const request = new Request('http://localhost:3000/api/sync', {
      method: 'POST',
      body: JSON.stringify({ action: 'pull', payload: {} }),
    });

    const response = await POST(request);
    expect(response.status).toBe(401);
  });

  it('returns 400 for invalid action', async () => {
    mockedGetServerSession.mockResolvedValue({
      user: { email: 'test@example.com', name: 'Test' },
      expires: '2099-01-01',
    });

    const request = new Request('http://localhost:3000/api/sync', {
      method: 'POST',
      body: JSON.stringify({ action: 'invalid' }),
    });

    const response = await POST(request);
    expect(response.status).toBe(400);
  });

  it('handles pull action and returns records', async () => {
    mockedGetServerSession.mockResolvedValue({
      user: { email: 'test@example.com', name: 'Test' },
      expires: '2099-01-01',
    });

    const mockFrom = await getMockFrom();
    const mockQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      gt: vi.fn().mockReturnThis(),
      in: vi.fn().mockReturnThis(),
      order: vi.fn().mockResolvedValue({
        data: [
          {
            entity_type: 'conversations',
            entity_id: 'test-id',
            data: { title: 'Hello' },
            updated_at: '2025-03-01T12:00:00.000Z',
            device_id: 'device-1',
            sync_version: 5,
            deleted_at: null,
          },
        ],
        error: null,
      }),
    };
    mockFrom.mockReturnValue(mockQuery);

    const payload: SyncPullRequest = {
      deviceId: 'device-1' as any,
      lastSyncVersion: 0,
      entityTypes: ['conversations'],
    };

    const request = new Request('http://localhost:3000/api/sync', {
      method: 'POST',
      body: JSON.stringify({ action: 'pull', payload }),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.records).toHaveLength(1);
    expect(body.records[0].entityType).toBe('conversations');
    expect(body.serverVersion).toBe(5);
  });

  it('handles push action and processes records', async () => {
    mockedGetServerSession.mockResolvedValue({
      user: { email: 'test@example.com', name: 'Test' },
      expires: '2099-01-01',
    });

    const mockFrom = await getMockFrom();

    // Mock for getting current server version
    const versionQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({ data: [], error: null }),
    };

    // Mock for checking existing records
    const existingQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: null }),
    };

    // Mock for upserting
    const upsertQuery = {
      upsert: vi.fn().mockResolvedValue({ error: null }),
    };

    let callCount = 0;
    mockFrom.mockImplementation(() => {
      callCount++;
      if (callCount === 1) return versionQuery;
      if (callCount === 2) return existingQuery;
      return upsertQuery;
    });

    const payload: SyncPushRequest = {
      deviceId: 'device-1' as any,
      records: [
        {
          entityType: 'conversations',
          entityId: 'conv-1' as any,
          data: { title: 'Test' },
          updatedAt: '2025-03-01T12:00:00.000Z' as any,
          deviceId: 'device-1' as any,
          syncVersion: 1,
          deletedAt: null,
        },
      ],
    };

    const request = new Request('http://localhost:3000/api/sync', {
      method: 'POST',
      body: JSON.stringify({ action: 'push', payload }),
    });

    const response = await POST(request);
    expect(response.status).toBe(200);

    const body = await response.json();
    expect(body.accepted).toBe(1);
    expect(body.conflicts).toHaveLength(0);
  });
});
