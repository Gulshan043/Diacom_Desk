import type { AuthUser, FieldErrors, RegistrationInput, SignInInput } from '@/lib/auth/validation';
import { closeDataset } from '@/services/intakeService';
import { openLibraryFor } from '@/services/libraryService';
import { useAuthStore } from '@/store/authStore';

/**
 * Accounts: sign in, register and sign out through the app's /api/auth
 * routes. The session lives in an httpOnly cookie the page cannot read.
 * Only the saved study list depends on being signed in (each user has their
 * own); loading and viewing studies work the same without an account.
 */

export type AuthResult<T> = { ok: true } | { ok: false; message: string; fields?: FieldErrors<T> };

async function post(path: string, body?: unknown): Promise<Response> {
  return fetch(path, {
    method: 'POST',
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function readError<T>(response: Response): Promise<AuthResult<T>> {
  try {
    const body = (await response.json()) as { error?: string; fields?: FieldErrors<T> };
    return { ok: false, message: body.error ?? 'Something went wrong. Please try again.', fields: body.fields };
  } catch {
    return { ok: false, message: 'Something went wrong. Please try again.' };
  }
}

const OFFLINE: AuthResult<never> = { ok: false, message: 'The server could not be reached. Check your connection.' };

function signedIn(user: AuthUser | null): void {
  useAuthStore.getState().setUser(user);
  void openLibraryFor(user?.id ?? null);
}

let started: Promise<void> | null = null;

/** Finds out who is signed in, once per page load, then restores that user's saved study list. */
export function initAuth(): Promise<void> {
  started ??= (async () => {
    let user: AuthUser | null = null;
    try {
      const response = await fetch('/api/auth/me', { credentials: 'same-origin', cache: 'no-store' });
      if (response.ok) user = ((await response.json()) as { user: AuthUser | null }).user;
    } catch (error) {
      console.warn('[DICOM Desk] Could not check the session', error);
    }
    signedIn(user);
  })();
  return started;
}

async function authenticate<T>(path: string, input: T): Promise<AuthResult<T>> {
  let response: Response;
  try {
    response = await post(path, input);
  } catch {
    return OFFLINE;
  }
  if (!response.ok) return readError<T>(response);
  const { user } = (await response.json()) as { user: AuthUser };
  signedIn(user);
  useAuthStore.getState().closeDialog();
  return { ok: true };
}

export const signIn = (input: SignInInput) => authenticate('/api/auth/login', input);
export const register = (input: RegistrationInput) => authenticate('/api/auth/register', input);

/**
 * Signs out. The open studies are closed, so the next person at this browser
 * does not see them; the user's saved list stays for their next sign-in.
 */
export async function signOut(): Promise<void> {
  try {
    await post('/api/auth/logout');
  } catch (error) {
    console.warn('[DICOM Desk] Could not reach the server to sign out', error);
  }
  closeDataset();
  signedIn(null);
}
