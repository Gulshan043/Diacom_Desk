import type { NextRequest } from 'next/server';
import { userForSession } from '@/server/accounts';
import { clearSessionCookie, failure, json, SESSION_COOKIE } from '@/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** The signed-in user, or null. */
export async function GET(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return json({ user: null });
  try {
    const user = await userForSession(token);
    const response = json({ user });
    // An expired or deleted session: drop the stale cookie.
    if (!user) clearSessionCookie(response);
    return response;
  } catch (error) {
    return failure(error);
  }
}
