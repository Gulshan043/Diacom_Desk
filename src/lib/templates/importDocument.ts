import { TEMPLATE_LIMITS, isSfdt } from './template';

/*
 * Files a template's document can be imported from, in the browser: the
 * Document Editor's own .sfdt (what File > Export saves) and plain text.
 * Word files (.docx) need Syncfusion's conversion server, which the app does
 * not run.
 */

/** For the file picker. */
export const IMPORT_ACCEPT = '.sfdt,.txt';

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

/** The document in a file the user picked, as SFDT, or why it cannot be imported. */
export function readImportedDocument(fileName: string, text: string, bytes: number): ImportedDocument {
  if (bytes > TEMPLATE_LIMITS.contentBytes) {
    return { ok: false, error: `${fileName} is too large (10 MB at most).` };
  }
  const extension = fileName.toLowerCase().match(/\.([^.]+)$/)?.[1] ?? '';
  if (extension === 'sfdt') {
    const sfdt = text.replace(/^﻿/, '');
    return isSfdt(sfdt) ? { ok: true, sfdt } : { ok: false, error: `${fileName} is not a Document Editor document.` };
  }
  if (extension === 'txt') return { ok: true, sfdt: textToSfdt(text) };
  if (extension === 'docx' || extension === 'doc') {
    return { ok: false, error: 'Word files cannot be imported. In Word, save it as plain text (.txt), or import a .sfdt exported from the editor.' };
  }
  return { ok: false, error: `${fileName} cannot be imported: choose a .sfdt or .txt file.` };
}
