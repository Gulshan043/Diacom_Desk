import type { NextRequest } from 'next/server';
import { hasErrors, stringField, validateSignIn } from '@/lib/auth/validation';
import { createSession, verifyCredentials } from '@/server/accounts';
import { errorResponse, failure, isRateLimited, isSameOrigin, json, readJson, setSessionCookie } from '@/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Signs in with email and password. */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return errorResponse(403, 'This request is not allowed.');
  if (isRateLimited(request)) return errorResponse(429, 'Too many attempts. Please wait a few minutes and try again.');
  const body = await readJson(request);
  const input = { email: stringField(body, 'email'), password: stringField(body, 'password') };
  const fields = validateSignIn(input);
  if (hasErrors(fields)) return errorResponse(400, 'Please check the highlighted fields.', fields);

  try {
    const user = await verifyCredentials(input.email, input.password);
    // One message for both cases, so the form does not reveal which emails have accounts.
    if (!user) return errorResponse(401, 'The email or password is incorrect.');
    const { token, expiresAt } = await createSession(user.id);
    const response = json({ user });
    setSessionCookie(response, request, token, expiresAt);
    return response;
  } catch (error) {
    return failure(error);
  }
}
