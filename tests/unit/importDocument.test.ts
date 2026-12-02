import { describe, expect, it } from 'vitest';
import { readImportedDocument, textToSfdt } from '@/lib/templates/importDocument';

describe('textToSfdt', () => {
  it('makes one paragraph per line, keeping empty lines and dropping a byte order mark', () => {
    const doc = JSON.parse(textToSfdt('﻿Findings\r\n\nNormal.')) as {
      sections: { blocks: { inlines: { text: string }[] }[] }[];
    };
    expect(doc.sections[0]?.blocks).toEqual([{ inlines: [{ text: 'Findings' }] }, { inlines: [] }, { inlines: [{ text: 'Normal.' }] }]);
  });
});

describe('readImportedDocument', () => {
  const sfdt = JSON.stringify({ sections: [] });

  it('takes a .sfdt file as it is, and a .txt file as paragraphs', () => {
    expect(readImportedDocument('Chest.SFDT', sfdt, sfdt.length)).toEqual({ ok: true, sfdt });
    expect(readImportedDocument('notes.txt', 'Hello', 5)).toEqual({ ok: true, sfdt: textToSfdt('Hello') });
  });

  it('refuses a .sfdt file that is not a document, Word files, other files and files over 10 MB', () => {
    expect(readImportedDocument('bad.sfdt', 'not json', 8)).toEqual({ ok: false, error: 'bad.sfdt is not a Document Editor document.' });
    expect(readImportedDocument('report.docx', '', 10)).toMatchObject({ ok: false, error: expect.stringContaining('Word files') });
    expect(readImportedDocument('scan.pdf', '', 10)).toMatchObject({ ok: false, error: expect.stringContaining('.sfdt or .txt') });
    expect(readImportedDocument('big.txt', 'x', 11 * 1024 * 1024)).toMatchObject({ ok: false, error: expect.stringContaining('too large') });
  });
});
