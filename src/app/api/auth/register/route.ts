import type { NextRequest } from 'next/server';
import { hasErrors, stringField, validateRegistration } from '@/lib/auth/validation';
import { createSession, createUser, EmailTakenError } from '@/server/accounts';
import { errorResponse, failure, isRateLimited, isSameOrigin, json, readJson, setSessionCookie } from '@/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Creates an account and signs it in. */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return errorResponse(403, 'This request is not allowed.');
  if (isRateLimited(request)) return errorResponse(429, 'Too many attempts. Please wait a few minutes and try again.');
  const body = await readJson(request);
  const input = {
    name: stringField(body, 'name'),
    email: stringField(body, 'email'),
    password: stringField(body, 'password'),
  };
  const fields = validateRegistration(input);
  if (hasErrors(fields)) return errorResponse(400, 'Please check the highlighted fields.', fields);

  try {
    const user = await createUser(input.name, input.email, input.password);
    const { token, expiresAt } = await createSession(user.id);
    const response = json({ user }, 201);
    setSessionCookie(response, request, token, expiresAt);
    return response;
  } catch (error) {
    if (error instanceof EmailTakenError) {
      return errorResponse(409, error.message, { email: 'An account with this email already exists.' });
    }
    return failure(error);
  }
}
