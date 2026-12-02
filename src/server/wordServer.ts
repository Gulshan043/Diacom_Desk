import { isSfdt } from '@/lib/templates/template';

/*
 * Syncfusion's Word Processor server (docker-compose.yml), which turns Word
 * files (.doc, .docx) into SFDT, the Document Editor's format: the editor
 * cannot read Word files in the browser. It runs beside the app, reached at
 * WORD_SERVER_URL from this server only; browsers never call it (their
 * Content Security Policy allows the app's own origin only).
 */

/** No WORD_SERVER_URL, or the server did not answer. */
export class WordServerUnavailableError extends Error {
  constructor(cause?: unknown) {
    super('Word import is unavailable right now. Import a .sfdt or .txt file, or try again later.', { cause });
    this.name = 'WordServerUnavailableError';
  }
}

/** The server answered, but could not read the file. */
export class WordFileUnreadableError extends Error {
  constructor(fileName: string) {
    super(`${fileName} could not be read as a Word document.`);
    this.name = 'WordFileUnreadableError';
  }
}

const TIMEOUT_MS = 60_000;

function serverUrl(): string {
  const url = process.env.WORD_SERVER_URL?.trim();
  if (!url) throw new WordServerUnavailableError();
  return url.endsWith('/') ? url : `${url}/`;
}

/**
 * The SFDT in the server's answer: the document itself, or (depending on the
 * server version) the document as a JSON string.
 */
export function sfdtFromResponse(text: string): string | null {
  if (isSfdt(text)) return text;
  try {
    const inner: unknown = JSON.parse(text);
    return typeof inner === 'string' && isSfdt(inner) ? inner : null;
  } catch {
    return null;
  }
}

/** Converts a Word file to SFDT on the Word Processor server. */
export async function importWordDocument(file: Blob, fileName: string): Promise<string> {
  const form = new FormData();
  form.append('files', file, fileName);
  let response: Response;
  try {
    response = await fetch(new URL('api/documenteditor/Import', serverUrl()), {
      method: 'POST',
      body: form,
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof WordServerUnavailableError) throw error;
    throw new WordServerUnavailableError(error);
  }
  // A gateway's answer: the server is down or starting. Anything else that fails is about this file
  // (the server answers 500 when it cannot read one).
  if ([502, 503, 504].includes(response.status)) throw new WordServerUnavailableError(response.status);
  const sfdt = response.ok ? sfdtFromResponse(await response.text()) : null;
  if (!sfdt) throw new WordFileUnreadableError(fileName);
  return sfdt;
}
