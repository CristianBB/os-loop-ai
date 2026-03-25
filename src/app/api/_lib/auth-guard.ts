import { getServerSession } from 'next-auth';
import { NextResponse } from 'next/server';
import { authOptions } from '../auth/[...nextauth]/auth-options';

export interface AuthenticatedSession {
  user: {
    id: string;
    email: string;
    name?: string | null;
  };
}

export async function requireAuth(
  request: Request,
): Promise<AuthenticatedSession | NextResponse> {
  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 401 },
    );
  }

  return {
    user: {
      id: (session.user as any).id ?? session.user.email,
      email: session.user.email,
      name: session.user.name,
    },
  };
}

export function isAuthError(result: AuthenticatedSession | NextResponse): result is NextResponse {
  return result instanceof NextResponse;
}
