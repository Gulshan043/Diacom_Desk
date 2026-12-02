import { crc32, deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { expandSfdt, hasContent, splitDocument } from '@/lib/templates/letterhead';

/** A zip holding one deflated file, as the Word Processor server compresses SFDT. */
function zipOne(name: string, text: string): Buffer {
  const data = Buffer.from(text);
  const packed = deflateRawSync(data);
  const fileName = Buffer.from(name);
  const crc = crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(8, 8);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(packed.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(fileName.length, 26);
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(packed.length, 20);
  central.writeUInt32LE(data.length, 24);
  central.writeUInt16LE(fileName.length, 28);
  const centralOffset = local.length + fileName.length + packed.length;
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 8);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(central.length + fileName.length, 12);
  end.writeUInt32LE(centralOffset, 16);
  return Buffer.concat([local, fileName, packed, central, fileName, end]);
}

const para = (text: string) => ({ i: [{ tlp: text }] });

/** An optimized SFDT letterhead: body, page header and page footer. */
const optimized = {
  optimizeSfdt: true,
  sec: [
    {
      secpr: { pw: 612, ph: 792 },
      b: [para('Body text')],
      hf: { h: { b: [para('CITY IMAGING CENTRE')] }, f: { b: [para('Disclaimer')] }, eh: { b: [para('')] } },
    },
  ],
  sty: [{ n: 'Normal' }],
  imgs: {},
};

const runs = (sfdt: string | null) => {
  const found: string[] = [];
  JSON.parse(sfdt ?? 'null', (key, value: unknown) => {
    if ((key === 'tlp' || key === 'text') && typeof value === 'string') found.push(value);
    return value;
  });
  return found;
};

describe('expandSfdt', () => {
  it('reads plain SFDT, and the compressed form the Word Processor server answers', async () => {
    expect(await expandSfdt(JSON.stringify(optimized))).toEqual(optimized);
    const compressed = JSON.stringify({ sfdt: zipOne('sfdt', JSON.stringify(optimized)).toString('base64') });
    expect(await expandSfdt(compressed)).toEqual(optimized);
    expect(await expandSfdt('not json')).toBeNull();
    expect(await expandSfdt(JSON.stringify({ sfdt: 'not a zip' }))).toBeNull();
  });
});

describe('splitDocument', () => {
  it('splits a letterhead into its body, page header and page footer, each a document with its styles and page', async () => {
    const parts = (await splitDocument(JSON.stringify(optimized)))!;
    expect(runs(parts.body)).toEqual(['Body text']);
    expect(JSON.parse(parts.body).sec[0].hf).toEqual({});
    expect(runs(parts.header)).toEqual(['CITY IMAGING CENTRE']);
    expect(runs(parts.footer)).toEqual(['Disclaimer']);
    const header = JSON.parse(parts.header!);
    expect(header.sty).toEqual(optimized.sty);
    expect(header.sec[0].secpr).toEqual({ pw: 612, ph: 792 });
    expect(header.sec[0].hf).toEqual({});
  });

  it('takes full key names, a first-page header when there is no other, and reports empty parts as none', async () => {
    const full = {
      sections: [
        {
          sectionFormat: { pageWidth: 612 },
          blocks: [{ inlines: [{ text: 'Body' }] }],
          headersFooters: { firstPageHeader: { blocks: [{ inlines: [{ text: 'First page only' }] }] }, footer: { blocks: [{ inlines: [] }] } },
        },
      ],
    };
    const parts = (await splitDocument(JSON.stringify(full)))!;
    expect(runs(parts.header)).toEqual(['First page only']);
    expect(parts.footer).toBeNull();
    expect(JSON.parse(parts.body).sections[0].headersFooters).toEqual({});
  });

  it('gives a document without page headers and footers back as its body', async () => {
    const plain = { sections: [{ blocks: [{ inlines: [{ text: 'Report Date' }] }] }] };
    const parts = (await splitDocument(JSON.stringify(plain)))!;
    expect(runs(parts.body)).toEqual(['Report Date']);
    expect(parts.header).toBeNull();
    expect(parts.footer).toBeNull();
    expect(await splitDocument('[]')).toBeNull();
  });
});

describe('hasContent', () => {
  it('counts text other than spaces, images and shapes', () => {
    expect(hasContent([para('  ')])).toBe(false);
    expect(hasContent([para('x')])).toBe(true);
    expect(hasContent([{ i: [{ img: 0 }] }])).toBe(true);
    expect(hasContent([{ inlines: [{ imageString: 'data:image/png;base64,AA' }] }])).toBe(true);
    expect(hasContent([])).toBe(false);
  });
});
