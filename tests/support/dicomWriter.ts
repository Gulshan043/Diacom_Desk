/**
 * Minimal DICOM Part 10 writer used to build test fixtures and synthetic
 * sample data. It supports the encodings the tests need: explicit and
 * implicit VR little endian, explicit VR big endian, deflate, and
 * encapsulated pixel data.
 *
 * Self-contained and limited to erasable TypeScript syntax so that Node can
 * run it directly (`node scripts/generate-sample-data.ts`).
 */

export type VR =
  | 'AE' | 'AS' | 'CS' | 'DA' | 'DS' | 'DT' | 'IS' | 'LO' | 'LT' | 'OB' | 'OW' | 'PN'
  | 'SH' | 'SS' | 'ST' | 'TM' | 'UI' | 'UL' | 'UN' | 'US' | 'UT' | 'FL' | 'FD';

export type ElementValue = string | readonly string[] | number | readonly number[] | Uint8Array;

export interface ElementSpec {
  /** Tag as a number, e.g. 0x00100010. */
  tag: number;
  vr: VR;
  value: ElementValue;
}

export interface WriteOptions {
  transferSyntaxUID?: string;
  /** Overrides (0002,0002). Defaults to the data set's SOP Class UID. */
  mediaStorageSOPClassUID?: string;
  /** Omit the 128-byte preamble and "DICM" prefix (produces a non-P10 file). */
  omitPreamble?: boolean;
  /** Required for the deflated transfer syntax: raw DEFLATE of the data set. */
  deflate?: (bytes: Uint8Array) => Uint8Array;
  /** Writes pixel data (7FE0,0010) as encapsulated fragments. */
  encapsulatedFrames?: readonly Uint8Array[];
}

export const TS = {
  ImplicitLittle: '1.2.840.10008.1.2',
  ExplicitLittle: '1.2.840.10008.1.2.1',
  ExplicitBig: '1.2.840.10008.1.2.2',
  Deflated: '1.2.840.10008.1.2.1.99',
  JpegBaseline: '1.2.840.10008.1.2.4.50',
  Mpeg2: '1.2.840.10008.1.2.4.100',
} as const;

const LONG_LENGTH_VRS = new Set(['OB', 'OW', 'UN', 'UT', 'SQ', 'OF', 'OD', 'OL', 'UC', 'UR', 'UV', 'SV', 'OV']);
const BINARY_NUMBER_BYTES: Partial<Record<VR, number>> = { US: 2, SS: 2, UL: 4, FL: 4, FD: 8 };

class ByteWriter {
  private chunks: Uint8Array[] = [];
  private littleEndian: boolean;

  constructor(littleEndian: boolean) {
    this.littleEndian = littleEndian;
  }

  bytes(data: Uint8Array): void {
    this.chunks.push(data);
  }

  uint16(value: number): void {
    const b = new Uint8Array(2);
    new DataView(b.buffer).setUint16(0, value, this.littleEndian);
    this.chunks.push(b);
  }

  uint32(value: number): void {
    const b = new Uint8Array(4);
    new DataView(b.buffer).setUint32(0, value, this.littleEndian);
    this.chunks.push(b);
  }

  ascii(text: string): void {
    this.chunks.push(asciiBytes(text));
  }

  toBytes(): Uint8Array {
    return concat(this.chunks);
  }
}

export function concat(chunks: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

function asciiBytes(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i) & 0xff;
  return out;
}

function encodeValue(vr: VR, value: ElementValue, littleEndian: boolean): Uint8Array {
  let bytes: Uint8Array;
  const numberBytes = BINARY_NUMBER_BYTES[vr];

  if (value instanceof Uint8Array) {
    bytes = value;
  } else if (numberBytes !== undefined) {
    const values = (Array.isArray(value) ? value : [value]) as number[];
    bytes = new Uint8Array(values.length * numberBytes);
    const view = new DataView(bytes.buffer);
    values.forEach((v, i) => {
      const at = i * numberBytes;
      if (vr === 'US') view.setUint16(at, v, littleEndian);
      else if (vr === 'SS') view.setInt16(at, v, littleEndian);
      else if (vr === 'UL') view.setUint32(at, v, littleEndian);
      else if (vr === 'FL') view.setFloat32(at, v, littleEndian);
      else view.setFloat64(at, v, littleEndian);
    });
  } else {
    const values = Array.isArray(value) ? value : [value];
    bytes = asciiBytes(values.map(String).join('\\'));
  }

  if (bytes.length % 2 === 0) return bytes;
  const padded = new Uint8Array(bytes.length + 1);
  padded.set(bytes);
  padded[bytes.length] = vr === 'UI' || vr === 'OB' || vr === 'UN' ? 0x00 : 0x20;
  return padded;
}

function swap16(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    out[i] = bytes[i + 1] as number;
    out[i + 1] = bytes[i] as number;
  }
  return out;
}

function writeTag(w: ByteWriter, tag: number): void {
  w.uint16(tag >>> 16);
  w.uint16(tag & 0xffff);
}

function writeElement(w: ByteWriter, el: ElementSpec, explicit: boolean, littleEndian: boolean): void {
  let value = encodeValue(el.vr, el.value, littleEndian);
  // OW is a stream of 16-bit words, so it is byte-swapped in big endian.
  if (!littleEndian && el.vr === 'OW' && el.value instanceof Uint8Array) value = swap16(value);
  writeTag(w, el.tag);
  if (explicit) {
    w.ascii(el.vr);
    if (LONG_LENGTH_VRS.has(el.vr)) {
      w.uint16(0);
      w.uint32(value.length);
    } else {
      w.uint16(value.length);
    }
  } else {
    w.uint32(value.length);
  }
  w.bytes(value);
}

function writeEncapsulatedPixelData(w: ByteWriter, frames: readonly Uint8Array[]): void {
  writeTag(w, 0x7fe00010);
  w.ascii('OB');
  w.uint16(0);
  w.uint32(0xffffffff);
  // Empty basic offset table item.
  writeTag(w, 0xfffee000);
  w.uint32(0);
  for (const frame of frames) {
    const data = frame.length % 2 === 0 ? frame : concat([frame, new Uint8Array(1)]);
    writeTag(w, 0xfffee000);
    w.uint32(data.length);
    w.bytes(data);
  }
  // Sequence delimitation item.
  writeTag(w, 0xfffee0dd);
  w.uint32(0);
}

function findString(elements: readonly ElementSpec[], tag: number): string | undefined {
  const el = elements.find((e) => e.tag === tag);
  return typeof el?.value === 'string' ? el.value : undefined;
}

export function writeDicom(elements: readonly ElementSpec[], options: WriteOptions = {}): Uint8Array {
  const transferSyntaxUID = options.transferSyntaxUID ?? TS.ExplicitLittle;
  const explicit = transferSyntaxUID !== TS.ImplicitLittle;
  const littleEndian = transferSyntaxUID !== TS.ExplicitBig;

  const sorted = [...elements].sort((a, b) => a.tag - b.tag);

  // Data set
  const body = new ByteWriter(littleEndian);
  for (const el of sorted) writeElement(body, el, explicit, littleEndian);
  if (options.encapsulatedFrames) writeEncapsulatedPixelData(body, options.encapsulatedFrames);
  let dataSet = body.toBytes();
  if (transferSyntaxUID === TS.Deflated) {
    if (!options.deflate) throw new Error('writeDicom: a deflate function is required for the deflated syntax');
    dataSet = options.deflate(dataSet);
  }

  // File meta information: always explicit VR little endian.
  const metaElements: ElementSpec[] = [
    { tag: 0x00020001, vr: 'OB', value: new Uint8Array([0, 1]) },
    {
      tag: 0x00020002,
      vr: 'UI',
      value: options.mediaStorageSOPClassUID ?? findString(elements, 0x00080016) ?? '1.2.840.10008.5.1.4.1.1.7',
    },
    { tag: 0x00020003, vr: 'UI', value: findString(elements, 0x00080018) ?? '1.2.3.4' },
    { tag: 0x00020010, vr: 'UI', value: transferSyntaxUID },
    { tag: 0x00020012, vr: 'UI', value: '2.25.271828182845904523536028747135266249' },
    { tag: 0x00020013, vr: 'SH', value: 'DICOMDESK_TEST' },
  ];
  const meta = new ByteWriter(true);
  for (const el of metaElements) writeElement(meta, el, true, true);
  const metaBytes = meta.toBytes();

  const header = new ByteWriter(true);
  if (!options.omitPreamble) {
    header.bytes(new Uint8Array(128));
    header.ascii('DICM');
  }
  writeElement(header, { tag: 0x00020000, vr: 'UL', value: metaBytes.length }, true, true);

  return concat([header.toBytes(), metaBytes, dataSet]);
}

/** Wraps bytes in a File, as the browser would hand them to the app. */
export function toFile(bytes: Uint8Array, name: string): File {
  return new File([bytes as Uint8Array<ArrayBuffer>], name, { type: 'application/dicom' });
}
