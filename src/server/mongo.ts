import { MongoClient, type Db } from 'mongodb';

/**
 * The MongoDB connection for user accounts. Only accounts and sessions are
 * stored there; DICOM files and study data never leave the browser.
 *
 * One client per server process: kept on globalThis so hot reloads in
 * development reuse it instead of opening a new pool each time.
 */

const holder = globalThis as unknown as { __medlensMongo?: Promise<MongoClient> };

/** The accounts database is not configured or cannot be reached. */
export class AccountsUnavailableError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'AccountsUnavailableError';
  }
}

async function ensureIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection('users').createIndex({ email: 1 }, { unique: true }),
    db.collection('sessions').createIndex({ tokenHash: 1 }, { unique: true }),
    db.collection('sessions').createIndex({ userId: 1 }),
    // MongoDB deletes each session once its expiry time has passed.
    db.collection('sessions').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
}

const databaseName = () => process.env.MONGODB_DB || 'medlens';

export async function getDb(): Promise<Db> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new AccountsUnavailableError('MONGODB_URI is not set.');
  holder.__medlensMongo ??= (async () => {
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 10_000, appName: 'medlens' });
    await client.connect();
    await ensureIndexes(client.db(databaseName()));
    return client;
  })().catch((error: unknown) => {
    // Try again on the next request rather than caching the failure.
    holder.__medlensMongo = undefined;
    throw new AccountsUnavailableError('The accounts database could not be reached.', { cause: error });
  });
  return (await holder.__medlensMongo).db(databaseName());
}
