import { NextResponse, type NextRequest } from 'next/server';
import type { AuthUser } from '@/lib/auth/validation';
import { SESSION_DAYS, userForSession } from './accounts';
import { AccountsUnavailableError } from './mongo';

/** Request checks and responses shared by the account API routes. */

export const SESSION_COOKIE = 'medlens_session';

export function json<T>(body: T, status = 200): NextResponse<T> {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
}

export const errorResponse = (status: number, error: string, fields?: Record<string, string>) =>
  json({ error, ...(fields ? { fields } : {}) }, status);

/**
 * Refuses requests sent from another site. The session cookie is SameSite=Lax,
 * which already keeps it off cross-site POSTs; this is a second line.
 */
export function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return request.headers.get('sec-fetch-site') !== 'cross-site';
  try {
    return new URL(origin).host === (request.headers.get('x-forwarded-host') ?? request.headers.get('host'));
  } catch {
    return false;
  }
}

export async function readJson(request: NextRequest): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

const WINDOW_MS = 10 * 60 * 1000;
// Overridable for the browser tests, which create many accounts from one address.
const MAX_ATTEMPTS = Number(process.env.AUTH_MAX_ATTEMPTS) || 20;
const attempts = new Map<string, { count: number; resetAt: number }>();

/**
 * At most MAX_ATTEMPTS sign-in and registration attempts per address every
 * ten minutes, to slow down password guessing. Held in memory: per server
 * process, reset on restart.
 */
export function isRateLimited(request: NextRequest): boolean {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'local';
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    if (attempts.size > 10_000) {
      for (const [key, value] of attempts) if (value.resetAt <= now) attempts.delete(key);
    }
    attempts.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_ATTEMPTS;
}

export function setSessionCookie(response: NextResponse, request: NextRequest, token: string, expiresAt: Date): void {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: request.nextUrl.protocol === 'https:',
    path: '/',
    expires: expiresAt,
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 });
}

/**
 * Turns an unexpected failure into a response the form can show. `what` names
 * the feature for the database-unavailable message ("Accounts", "Templates").
 */
export function failure(error: unknown, what = 'Accounts'): NextResponse {
  if (error instanceof AccountsUnavailableError) {
    console.error(`[DICOM Desk] Database unavailable (${what})`, error.cause ?? error);
    return errorResponse(503, `${what} are unavailable right now. Please try again later.`);
  }
  console.error(`[DICOM Desk] ${what} request failed`, error);
  return errorResponse(500, 'Something went wrong. Please try again.');
}

/** The user signed in with this request's session cookie, or null (also for an expired session). */
export async function signedInUser(request: NextRequest): Promise<AuthUser | null> {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  return token ? userForSession(token) : null;
}
