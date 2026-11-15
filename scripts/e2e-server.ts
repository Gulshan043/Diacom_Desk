/**
 * The server the browser tests run against: the production build (`next
 * start`) with a throwaway in-memory MongoDB for accounts, so tests never
 * touch the real accounts database. Playwright starts this as its webServer
 * and stops it (and with it MongoDB) when the run ends.
 *
 * Usage: node scripts/e2e-server.ts <port>
 */
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { MongoMemoryServer } from 'mongodb-memory-server';

const port = process.argv[2] ?? '3100';
const mongo = await MongoMemoryServer.create();
const nextBin = createRequire(import.meta.url).resolve('next/dist/bin/next');

const server = spawn(process.execPath, [nextBin, 'start', '--port', port], {
  stdio: 'inherit',
  // Set here, so they win over .env.local (Next.js never overrides variables already set).
  env: { ...process.env, MONGODB_URI: mongo.getUri(), MONGODB_DB: 'medlens-e2e', AUTH_MAX_ATTEMPTS: '1000' },
});

let stopping = false;
async function stop(code: number): Promise<never> {
  if (!stopping) {
    stopping = true;
    server.kill();
    await mongo.stop().catch(() => undefined);
  }
  process.exit(code);
}

server.on('exit', (code) => void stop(code ?? 0));
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => void stop(0));
