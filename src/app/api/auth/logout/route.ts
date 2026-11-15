import type { NextRequest } from 'next/server';
import { deleteSession } from '@/server/accounts';
import { clearSessionCookie, errorResponse, isSameOrigin, json, SESSION_COOKIE } from '@/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Ends the session. The cookie is cleared even if the database cannot be reached. */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return errorResponse(403, 'This request is not allowed.');
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    try {
      await deleteSession(token);
    } catch (error) {
      console.error('[DICOM Desk] Could not delete the session', error);
    }
  }
  const response = json({ ok: true });
  clearSessionCookie(response);
  return response;
}
