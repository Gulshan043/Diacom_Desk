import { describe, expect, it } from 'vitest';
import { decodeText, resolveTextEncoding } from '@/lib/dicom/charset';
import { parseDicomFile } from '@/lib/dicom/parseDicomFile';
import { toFile, writeDicom, type ElementSpec } from '../support/dicomWriter';
import { imageElements } from '../support/fixtures';

const utf8 = (text: string) => new TextEncoder().encode(text);
const latin1 = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));

async function patientNameWith(nameBytes: Uint8Array, charset?: string): Promise<string | null> {
  const extra: ElementSpec[] = [{ tag: 0x00100010, vr: 'PN', value: nameBytes }];
  if (charset) extra.push({ tag: 0x00080005, vr: 'CS', value: charset });
  const result = await parseDicomFile(toFile(writeDicom(imageElements({ extra })), 'x.dcm'));
  if (!result.ok) throw new Error(result.message);
  return result.metadata.patientName;
}

describe('resolveTextEncoding', () => {
  it.each([
    [null, null],
    ['', null],
    ['ISO_IR 100', 'windows-1252'],
    ['ISO_IR 192', 'utf-8'],
    ['ISO_IR 144', 'iso-8859-5'],
    ['GB18030', 'gb18030'],
    ['ISO 2022 IR 6\\ISO 2022 IR 87', 'iso-2022-jp'],
    ['ISO 2022 IR 6\\ISO 2022 IR 149', 'euc-kr'],
    ['ISO 2022 IR 100', 'windows-1252'],
    ['SOMETHING ELSE', 'windows-1252'],
  ])('maps %j to %j', (charset, label) => {
    expect(resolveTextEncoding(charset).label).toBe(label);
  });

  it('strips escape sequences only for ISO 2022 single-byte and Korean/Chinese sets', () => {
    expect(resolveTextEncoding('ISO 2022 IR 100').stripEscapes).toBe(true);
    expect(resolveTextEncoding('ISO_IR 100').stripEscapes).toBe(false);
    expect(resolveTextEncoding('ISO 2022 IR 87').stripEscapes).toBe(false);
  });
});

describe('decodeText', () => {
  it('removes DICOM padding', () => {
    expect(decodeText(latin1('CHEST '), { label: 'windows-1252', stripEscapes: false })).toBe('CHEST');
    expect(decodeText(new Uint8Array([0x41, 0x00]), { label: null, stripEscapes: false })).toBe('A');
  });

  it('removes ISO 2022 escape sequences when requested', () => {
    const bytes = new Uint8Array([0x1b, 0x2d, 0x41, ...latin1('Ren\xe9')]);
    expect(decodeText(bytes, { label: 'windows-1252', stripEscapes: true })).toBe('René');
  });
});

describe('character sets in patient names', () => {
  it('decodes UTF-8 names declared as ISO_IR 192', async () => {
    expect(await patientNameWith(utf8('Müller^Jürgen'), 'ISO_IR 192')).toBe('Müller^Jürgen');
  });

  it('decodes Latin-1 names declared as ISO_IR 100', async () => {
    expect(await patientNameWith(latin1('Gonz\xe1lez^Jos\xe9'), 'ISO_IR 100')).toBe('González^José');
  });

  it('decodes Cyrillic names declared as ISO_IR 144', async () => {
    // "Иванов" in ISO-8859-5
    const bytes = new Uint8Array([0xb8, 0xd2, 0xd0, 0xdd, 0xde, 0xd2]);
    expect(await patientNameWith(bytes, 'ISO_IR 144')).toBe('Иванов');
  });

  it('accepts undeclared UTF-8 and falls back to Latin-1 for other bytes', async () => {
    expect(await patientNameWith(utf8('Žáček^Petr'))).toBe('Žáček^Petr');
    expect(await patientNameWith(latin1('M\xfcller^Hans'))).toBe('Müller^Hans');
  });
});
