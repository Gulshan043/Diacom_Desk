import { createHash, randomBytes } from 'node:crypto';
import { MongoServerError, ObjectId } from 'mongodb';
import { normalizeEmail, type AuthUser } from '@/lib/auth/validation';
import { getDb } from './mongo';
import { decoyHash, hashPassword, verifyPassword } from './password';

/**
 * Users and sessions. A session is a random token held by the browser in an
 * httpOnly cookie; the database keeps only its SHA-256, so a leaked database
 * cannot be used to sign in.
 */

export const SESSION_DAYS = 30;

interface UserDoc {
  _id: ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
}

interface SessionDoc {
  _id?: ObjectId;
  tokenHash: string;
  userId: ObjectId;
  createdAt: Date;
  expiresAt: Date;
}

export class EmailTakenError extends Error {
  constructor() {
    super('An account with this email already exists.');
    this.name = 'EmailTakenError';
  }
}

const users = async () => (await getDb()).collection<UserDoc>('users');
const sessions = async () => (await getDb()).collection<SessionDoc>('sessions');
const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

export function publicUser(user: UserDoc): AuthUser {
  return { id: user._id.toHexString(), name: user.name, email: user.email };
}

export async function createUser(name: string, email: string, password: string): Promise<AuthUser> {
  const user: UserDoc = {
    _id: new ObjectId(),
    name: name.trim(),
    email: normalizeEmail(email),
    passwordHash: await hashPassword(password),
    createdAt: new Date(),
  };
  try {
    await (await users()).insertOne(user);
  } catch (error) {
    if (error instanceof MongoServerError && error.code === 11000) throw new EmailTakenError();
    throw error;
  }
  return publicUser(user);
}

/** The user with this email and password, or null. Unknown emails take as long as wrong passwords. */
export async function verifyCredentials(email: string, password: string): Promise<AuthUser | null> {
  const user = await (await users()).findOne({ email: normalizeEmail(email) });
  if (!user) {
    await verifyPassword(password, await decoyHash());
    return null;
  }
  return (await verifyPassword(password, user.passwordHash)) ? publicUser(user) : null;
}

/** Starts a session and returns its token (for the cookie) and expiry. */
export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString('base64url');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await (await sessions()).insertOne({ tokenHash: tokenHash(token), userId: new ObjectId(userId), createdAt: now, expiresAt });
  return { token, expiresAt };
}

export async function userForSession(token: string): Promise<AuthUser | null> {
  const session = await (await sessions()).findOne({ tokenHash: tokenHash(token), expiresAt: { $gt: new Date() } });
  if (!session) return null;
  const user = await (await users()).findOne({ _id: session.userId });
  return user ? publicUser(user) : null;
}

export async function deleteSession(token: string): Promise<void> {
  await (await sessions()).deleteOne({ tokenHash: tokenHash(token) });
}
