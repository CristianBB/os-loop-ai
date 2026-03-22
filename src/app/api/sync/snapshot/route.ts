import { NextResponse } from 'next/server';
import { requireAuth, isAuthError } from '../../_lib/auth-guard';
import { getSupabaseClient } from '../../_lib/supabase-client';
import type { StateSnapshot } from '@/types';

export async function POST(request: Request) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  let snapshot: StateSnapshot;
  try {
    snapshot = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const supabase = getSupabaseClient();

  const { error } = await supabase.from('state_snapshots').upsert({
    user_id: auth.user.id,
    device_id: snapshot.deviceId,
    sync_version: snapshot.syncVersion,
    entities: snapshot.entities,
    timestamp: snapshot.timestamp,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ stored: true });
}

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const supabase = getSupabaseClient();

  const { data, error } = await supabase
    .from('state_snapshots')
    .select('*')
    .eq('user_id', auth.user.id)
    .order('timestamp', { ascending: false })
    .limit(1);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (!data || data.length === 0) {
    return NextResponse.json({ snapshot: null });
  }

  const row = data[0];
  const snapshot: StateSnapshot = {
    deviceId: row.device_id,
    syncVersion: row.sync_version,
    entities: row.entities,
    timestamp: row.timestamp,
  };

  return NextResponse.json({ snapshot });
}
