import { NextResponse } from 'next/server';
import { requireAuth, isAuthError } from '../_lib/auth-guard';
import { getSupabaseClient } from '../_lib/supabase-client';

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  return NextResponse.json({
    user: {
      id: auth.user.id,
      email: auth.user.email,
      name: auth.user.name,
    },
  });
}

export async function DELETE(request: Request) {
  const auth = await requireAuth(request);
  if (isAuthError(auth)) return auth;

  const supabase = getSupabaseClient();

  // Delete all user data: sync records, snapshots, devices
  const tables = ['sync_records', 'state_snapshots', 'devices'];
  for (const table of tables) {
    const { error } = await supabase.from(table).delete().eq('user_id', auth.user.id);
    if (error) {
      return NextResponse.json(
        { error: `Failed to delete from ${table}: ${error.message}` },
        { status: 500 },
      );
    }
  }

  return NextResponse.json({ deleted: true });
}
