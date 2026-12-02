import type { MongoClient } from 'mongodb';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { NextRequest } from 'next/server';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/documents/import/route';
import { createSession, createUser } from '@/server/accounts';
import { sfdtFromResponse } from '@/server/wordServer';

/**
 * Importing Word files: the route, sessions (an in-memory MongoDB) and the
 * Word Processor server, played here by a stubbed fetch.
 */

let mongo: MongoMemoryServer;
let token = '';

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri();
  process.env.MONGODB_DB = 'medlens-word-import-test';
  const user = await createUser('Dr Ada', 'ada@example.com', 'long enough');
  token = (await createSession(user.id)).token;
}, 120_000);

afterAll(async () => {
  const holder = globalThis as unknown as { __medlensMongo?: Promise<MongoClient> };
  await (await holder.__medlensMongo)?.close();
  await mongo?.stop();
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.WORD_SERVER_URL;
});

const SFDT = '{"sfdt":"UEsDBBQAAAAIAA"}';

function upload(fileName: string, { signedIn = true, bytes = 'PK\u0003\u0004 word' } = {}): NextRequest {
  const form = new FormData();
  form.append('file', new File([bytes], fileName));
  const headers = new Headers();
  if (signedIn) headers.set('cookie', `medlens_session=${token}`);
  return new NextRequest('http://localhost/api/documents/import', { method: 'POST', headers, body: form });
}

async function send(request: NextRequest) {
  const response = await POST(request);
  return { status: response.status, body: (await response.json()) as { sfdt?: string; error?: string } };
}

/** The Word Processor server, answering every request with `answer` (or failing to connect). */
function stubServer(answer: Response | Error) {
  const fetch = vi.fn(async () => {
    if (answer instanceof Error) throw answer;
    return answer;
  });
  vi.stubGlobal('fetch', fetch);
  process.env.WORD_SERVER_URL = 'http://word.test:6002';
  return fetch;
}

describe('POST /api/documents/import', () => {
  it('converts a .docx on the Word Processor server', async () => {
    const fetch = stubServer(new Response(SFDT));
    expect(await send(upload('CT Chest.docx'))).toEqual({ status: 200, body: { sfdt: SFDT } });
    const [url, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toBe('http://word.test:6002/api/documenteditor/Import');
    expect((init.body as FormData).get('files')).toBeInstanceOf(File);
    expect(((init.body as FormData).get('files') as File).name).toBe('CT Chest.docx');
  });

  it('takes .doc files too', async () => {
    stubServer(new Response(SFDT));
    expect((await send(upload('old report.DOC'))).status).toBe(200);
  });

  it('asks signed-out users to sign in, and refuses files that are not Word files', async () => {
    const fetch = stubServer(new Response(SFDT));
    expect((await send(upload('a.docx', { signedIn: false }))).status).toBe(401);
    expect(await send(upload('scan.pdf'))).toEqual({ status: 400, body: { error: 'scan.pdf is not a Word file (.doc or .docx).' } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('says Word import is unavailable when the server is not set up, unreachable or down', async () => {
    const unavailable = { status: 503, body: { error: expect.stringContaining('Word import is unavailable') } };
    expect(await send(upload('a.docx'))).toEqual(unavailable);
    stubServer(new TypeError('fetch failed'));
    expect(await send(upload('a.docx'))).toEqual(unavailable);
    stubServer(new Response('Bad gateway', { status: 502 }));
    expect(await send(upload('a.docx'))).toEqual(unavailable);
  });

  it('reports a file the server cannot read', async () => {
    stubServer(new Response('error', { status: 500 }));
    expect(await send(upload('broken.docx'))).toEqual({
      status: 422,
      body: { error: 'broken.docx could not be read as a Word document.' },
    });
    stubServer(new Response('<html>not a document</html>'));
    expect((await send(upload('odd.docx'))).status).toBe(422);
  });
});

describe('sfdtFromResponse', () => {
  it('takes the document, or the document as a JSON string, and nothing else', () => {
    expect(sfdtFromResponse(SFDT)).toBe(SFDT);
    expect(sfdtFromResponse(JSON.stringify(SFDT))).toBe(SFDT);
    expect(sfdtFromResponse('"just text"')).toBeNull();
    expect(sfdtFromResponse('[1]')).toBeNull();
  });
});
