import { NextResponse } from 'next/server';
import { requireAuth, isAuthError } from '../../_lib/auth-guard';
import { getSupabaseClient } from '../../_lib/supabase-client';
import type { DeviceRecord } from '@/types';

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('devices')
    .select('*')
    .eq('user_id', auth.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const devices: DeviceRecord[] = (data ?? []).map((row: any) => ({
    id: row.id,
    deviceName: row.device_name,
    lastSeenAt: row.last_seen_at,
    lastSyncedAt: row.last_synced_at,
    syncVersion: row.sync_version,
  }));

  return NextResponse.json(devices);
}

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  let body: { deviceName: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body.deviceName) {
    return NextResponse.json({ error: 'deviceName is required' }, { status: 400 });
  }

  const supabase = getSupabaseClient();
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from('devices')
    .insert({
      user_id: auth.user.id,
      device_name: body.deviceName,
      last_seen_at: now,
      last_synced_at: null,
      sync_version: 0,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const device: DeviceRecord = {
    id: data.id,
    deviceName: data.device_name,
    lastSeenAt: data.last_seen_at,
    lastSyncedAt: data.last_synced_at,
    syncVersion: data.sync_version,
  };

  return NextResponse.json(device, { status: 201 });
}

export async function PATCH(request: Request) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  let body: { deviceId: string; action: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (body.action === 'heartbeat') {
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from('devices')
      .update({ last_seen_at: new Date().toISOString() })
      .eq('id', body.deviceId)
      .eq('user_id', auth.user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ updated: true });
  }

  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}

export async function DELETE(request: Request) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  let body: { deviceId: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('devices')
    .delete()
    .eq('id', body.deviceId)
    .eq('user_id', auth.user.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ deleted: true });
}
