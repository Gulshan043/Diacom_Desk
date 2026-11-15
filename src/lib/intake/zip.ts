/**
 * A minimal ZIP reader for archives of DICOM files, working on a Blob so the
 * archive is never read into memory as a whole: the central directory is read
 * from the end of the file and each entry is sliced and inflated on its own.
 *
 * Supports stored and deflated entries and ZIP64 archives. Deflate uses the
 * browser's built-in DecompressionStream, so no code is downloaded for it.
 * Encrypted entries and other compression methods are reported, not read.
 */

export interface ZipEntry {
  /** Path inside the archive, with forward slashes. */
  path: string;
  /** 0 = stored, 8 = deflate. Anything else cannot be extracted. */
  method: number;
  encrypted: boolean;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

export class ZipError extends Error {
  override name = 'ZipError';
}

const EOCD_SIGNATURE = 0x06054b50;
const ZIP64_LOCATOR_SIGNATURE = 0x07064b50;
const ZIP64_EOCD_SIGNATURE = 0x06064b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const EOCD_SIZE = 22;
const MAX_COMMENT = 0xffff;
const U32_MAX = 0xffffffff;

export const ZIP_STORED = 0;
export const ZIP_DEFLATE = 8;

const COMPRESSION_NAMES: Record<number, string> = {
  1: 'Shrink',
  6: 'Implode',
  9: 'Deflate64',
  12: 'BZIP2',
  14: 'LZMA',
  93: 'Zstandard',
  95: 'XZ',
  98: 'PPMd',
  99: 'AES encryption',
};

export function compressionName(method: number): string {
  return COMPRESSION_NAMES[method] ?? `method ${method}`;
}

async function readBytes(blob: Blob, start: number, end: number): Promise<DataView> {
  return new DataView(await blob.slice(start, end).arrayBuffer());
}

function u64(view: DataView, offset: number): number {
  const value = view.getBigUint64(offset, true);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new ZipError('The archive is too large.');
  return Number(value);
}

const utf8 = new TextDecoder('utf-8');
const latin1 = new TextDecoder('latin1');

/** True if the file looks like a ZIP archive by its name or type. */
export function isZipFile(file: File): boolean {
  return (
    /\.zip$/i.test(file.name) ||
    file.type === 'application/zip' ||
    file.type === 'application/x-zip-compressed'
  );
}

/** Lists the files in an archive (folders are left out). */
export async function readZipEntries(blob: Blob): Promise<ZipEntry[]> {
  if (blob.size < EOCD_SIZE) throw new ZipError('The file is too small to be a ZIP archive.');

  // The end-of-central-directory record sits at the end, before an optional comment.
  const tailStart = Math.max(0, blob.size - EOCD_SIZE - MAX_COMMENT);
  const tail = await readBytes(blob, tailStart, blob.size);
  let eocd = -1;
  for (let i = tail.byteLength - EOCD_SIZE; i >= 0; i--) {
    if (tail.getUint32(i, true) === EOCD_SIGNATURE) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new ZipError('No ZIP directory was found. The file is not a ZIP archive or is truncated.');

  if (tail.getUint16(eocd + 4, true) !== 0 || tail.getUint16(eocd + 6, true) !== 0) {
    throw new ZipError('Split (multi-part) ZIP archives are not supported.');
  }
  let entryCount = tail.getUint16(eocd + 10, true);
  let directorySize = tail.getUint32(eocd + 12, true);
  let directoryOffset = tail.getUint32(eocd + 16, true);

  const locator = eocd - 20;
  if (locator >= 0 && tail.getUint32(locator, true) === ZIP64_LOCATOR_SIGNATURE) {
    const recordOffset = u64(tail, locator + 8);
    const record = await readBytes(blob, recordOffset, recordOffset + 56);
    if (record.byteLength < 56 || record.getUint32(0, true) !== ZIP64_EOCD_SIGNATURE) {
      throw new ZipError('The ZIP64 directory is damaged.');
    }
    entryCount = u64(record, 32);
    directorySize = u64(record, 40);
    directoryOffset = u64(record, 48);
  }

  if (directoryOffset + directorySize > blob.size) throw new ZipError('The ZIP directory points past the end of the file.');
  const directory = await readBytes(blob, directoryOffset, directoryOffset + directorySize);

  const entries: ZipEntry[] = [];
  let p = 0;
  for (let n = 0; n < entryCount; n++) {
    if (p + 46 > directory.byteLength || directory.getUint32(p, true) !== CENTRAL_SIGNATURE) {
      throw new ZipError('The ZIP directory is damaged.');
    }
    const flags = directory.getUint16(p + 8, true);
    const method = directory.getUint16(p + 10, true);
    let compressedSize = directory.getUint32(p + 20, true);
    let uncompressedSize = directory.getUint32(p + 24, true);
    const nameLength = directory.getUint16(p + 28, true);
    const extraLength = directory.getUint16(p + 30, true);
    const commentLength = directory.getUint16(p + 32, true);
    let localHeaderOffset = directory.getUint32(p + 42, true);

    const nameBytes = new Uint8Array(directory.buffer, directory.byteOffset + p + 46, nameLength);
    // Bit 11: the name is UTF-8. Older tools write their code page; latin1 keeps ASCII intact.
    const path = ((flags & 0x800) !== 0 ? utf8 : latin1).decode(nameBytes).replace(/\\/g, '/');

    // ZIP64 extra field: 64-bit values for the 32-bit fields set to 0xFFFFFFFF, in this order.
    let e = p + 46 + nameLength;
    const extraEnd = e + extraLength;
    while (e + 4 <= extraEnd) {
      const id = directory.getUint16(e, true);
      const size = directory.getUint16(e + 2, true);
      if (id === 0x0001) {
        let q = e + 4;
        if (uncompressedSize === U32_MAX) {
          uncompressedSize = u64(directory, q);
          q += 8;
        }
        if (compressedSize === U32_MAX) {
          compressedSize = u64(directory, q);
          q += 8;
        }
        if (localHeaderOffset === U32_MAX) localHeaderOffset = u64(directory, q);
      }
      e += 4 + size;
    }

    if (!path.endsWith('/')) {
      entries.push({
        path,
        method,
        encrypted: (flags & 0x1) !== 0,
        compressedSize,
        uncompressedSize,
        localHeaderOffset,
      });
    }
    p += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/** Reads one entry's contents. Throws a ZipError for encrypted or unsupported entries. */
export async function extractZipEntry(blob: Blob, entry: ZipEntry): Promise<Blob> {
  if (entry.encrypted) throw new ZipError('The file is encrypted (password-protected).');
  if (entry.method !== ZIP_STORED && entry.method !== ZIP_DEFLATE) {
    throw new ZipError(`The file is compressed with ${compressionName(entry.method)}, which is not supported.`);
  }

  const header = await readBytes(blob, entry.localHeaderOffset, entry.localHeaderOffset + 30);
  if (header.byteLength < 30 || header.getUint32(0, true) !== LOCAL_SIGNATURE) {
    throw new ZipError('The archive entry is damaged.');
  }
  const start = entry.localHeaderOffset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
  const end = start + entry.compressedSize;
  if (end > blob.size) throw new ZipError('The archive entry is truncated.');

  const data = blob.slice(start, end);
  if (entry.method === ZIP_STORED) return data;

  let inflated: Blob;
  try {
    inflated = await new Response(data.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob();
  } catch {
    throw new ZipError('The archive entry could not be decompressed. The archive may be damaged.');
  }
  if (inflated.size !== entry.uncompressedSize) {
    throw new ZipError('The archive entry decompressed to an unexpected size. The archive may be damaged.');
  }
  return inflated;
}
