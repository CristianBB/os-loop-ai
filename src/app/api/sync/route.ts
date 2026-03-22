import { NextResponse } from 'next/server';
import { requireAuth, isAuthError } from '../_lib/auth-guard';
import { getSupabaseClient } from '../_lib/supabase-client';
import type {
  SyncPullRequest,
  SyncPullResponse,
  SyncPushRequest,
  SyncPushResponse,
  SyncRemoteRecord,
} from '@/types';

interface SyncRequestBody {
  action: 'pull' | 'push';
  payload: SyncPullRequest | SyncPushRequest;
}

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  let body: SyncRequestBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body.action || !['pull', 'push'].includes(body.action)) {
    return NextResponse.json(
      { error: 'Invalid action. Must be "pull" or "push".' },
      { status: 400 },
    );
  }

  const supabase = getSupabaseClient();

  if (body.action === 'pull') {
    return handlePull(supabase, auth.user.id, body.payload as SyncPullRequest);
  }

  return handlePush(supabase, auth.user.id, body.payload as SyncPushRequest);
}

async function handlePull(
  supabase: ReturnType<typeof getSupabaseClient>,
  userId: string,
  payload: SyncPullRequest,
): Promise<NextResponse> {
  const { lastSyncVersion, entityTypes } = payload;

  const { data, error } = await supabase
    .from('sync_records')
    .select('*')
    .eq('user_id', userId)
    .gt('sync_version', lastSyncVersion)
    .in('entity_type', entityTypes)
    .order('sync_version', { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const records: SyncRemoteRecord[] = (data ?? []).map((row: any) => ({
    entityType: row.entity_type,
    entityId: row.entity_id,
    data: row.data,
    updatedAt: row.updated_at,
    deviceId: row.device_id,
    syncVersion: row.sync_version,
    deletedAt: row.deleted_at,
  }));

  const serverVersion =
    records.length > 0
      ? Math.max(...records.map((r) => r.syncVersion))
      : lastSyncVersion;

  const response: SyncPullResponse = { records, serverVersion };
  return NextResponse.json(response);
}

async function handlePush(
  supabase: ReturnType<typeof getSupabaseClient>,
  userId: string,
  payload: SyncPushRequest,
): Promise<NextResponse> {
  const { deviceId, records } = payload;

  // Get current server version
  const { data: versionData } = await supabase
    .from('sync_records')
    .select('sync_version')
    .eq('user_id', userId)
    .order('sync_version', { ascending: false })
    .limit(1);

  let serverVersion = versionData?.[0]?.sync_version ?? 0;
  const conflicts: any[] = [];
  let accepted = 0;

  for (const record of records) {
    // Check for conflicts
    const { data: existing } = await supabase
      .from('sync_records')
      .select('*')
      .eq('user_id', userId)
      .eq('entity_id', record.entityId)
      .single();

    if (existing && new Date(existing.updated_at) > new Date(record.updatedAt)) {
      conflicts.push({
        entityType: record.entityType,
        entityId: record.entityId,
        localVersion: record,
        remoteVersion: {
          entityType: existing.entity_type,
          entityId: existing.entity_id,
          data: existing.data,
          updatedAt: existing.updated_at,
          deviceId: existing.device_id,
          syncVersion: existing.sync_version,
          deletedAt: existing.deleted_at,
        },
        resolution: 'remote_wins',
      });
      continue;
    }

    serverVersion++;
    const { error } = await supabase.from('sync_records').upsert({
      user_id: userId,
      entity_type: record.entityType,
      entity_id: record.entityId,
      data: record.data,
      updated_at: record.updatedAt,
      device_id: deviceId,
      sync_version: serverVersion,
      deleted_at: record.deletedAt,
    });

    if (!error) {
      accepted++;
    }
  }

  const response: SyncPushResponse = { accepted, conflicts, serverVersion };
  return NextResponse.json(response);
}
