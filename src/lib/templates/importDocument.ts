import { TEMPLATE_LIMITS, isSfdt } from './template';

/*
 * Files a template's document can be imported from: the Document Editor's
 * own .sfdt (what File > Export saves) and plain text, read in the browser,
 * and Word files (.doc, .docx), which only Syncfusion's Word Processor server
 * can read (POST /api/documents/import).
 */

/** For the file picker. */
export const IMPORT_ACCEPT = '.sfdt,.txt,.doc,.docx';

export type ImportKind = 'sfdt' | 'text' | 'word';

/** How a file is imported, from its name; null for a file that cannot be. */
export function importKind(fileName: string): ImportKind | null {
  const extension = fileName.toLowerCase().match(/\.([^.]+)$/)?.[1] ?? '';
  if (extension === 'sfdt') return 'sfdt';
  if (extension === 'txt') return 'text';
  if (extension === 'docx' || extension === 'doc') return 'word';
  return null;
}

export type ImportedDocument = { ok: true; sfdt: string } | { ok: false; error: string };

/** Plain text as an SFDT document: one paragraph per line. */
export function textToSfdt(text: string): string {
  const lines = text.replace(/^﻿/, '').split(/\r\n|\r|\n/);
  return JSON.stringify({
    sections: [
      {
        blocks: lines.map((line) => ({ inlines: line ? [{ text: line }] : [] })),
        headersFooters: {},
      },
    ],
  });
}

/** Why a file cannot be imported (its type or size), or null when it can be. */
export function checkImportFile(fileName: string, bytes: number): string | null {
  if (!importKind(fileName)) return `${fileName} cannot be imported: choose a .docx, .doc, .sfdt or .txt file.`;
  if (bytes > TEMPLATE_LIMITS.contentBytes) return `${fileName} is too large (10 MB at most).`;
  return null;
}

/** A .sfdt or .txt file's document as SFDT, or why it cannot be imported. Word files go to the server instead. */
export function readImportedDocument(fileName: string, text: string, bytes: number): ImportedDocument {
  const refused = checkImportFile(fileName, bytes);
  if (refused) return { ok: false, error: refused };
  const kind = importKind(fileName);
  if (kind === 'sfdt') {
    const sfdt = text.replace(/^﻿/, '');
    return isSfdt(sfdt) ? { ok: true, sfdt } : { ok: false, error: `${fileName} is not a Document Editor document.` };
  }
  if (kind === 'text') return { ok: true, sfdt: textToSfdt(text) };
  return { ok: false, error: `${fileName} is a Word file: it is converted on the server.` };
}
