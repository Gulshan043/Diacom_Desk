import { parseDicom, type DataSet } from 'dicom-parser';
import { inflateRaw } from 'pako';
import { assessInstance, fail, type Assessment } from './assessInstance';
import { describePixelData, extractMetadata } from './extractMetadata';
import { Tag } from './tags';

/**
 * Most headers are a few kilobytes. Reading this much first avoids loading
 * pixel data during intake; larger headers fall back to a full read.
 */
export const HEADER_PROBE_BYTES = 128 * 1024;

const DICM_OFFSET = 128;
const UNDEFINED_LENGTH = 0xffffffff;

/** Thrown by the inflater when deflated data would need the whole file. */
class NeedsFullFileError extends Error {}

function hasDicmPrefix(bytes: Uint8Array): boolean {
  return (
    bytes.length >= DICM_OFFSET + 4 &&
    bytes[DICM_OFFSET] === 0x44 && // D
    bytes[DICM_OFFSET + 1] === 0x49 && // I
    bytes[DICM_OFFSET + 2] === 0x43 && // C
    bytes[DICM_OFFSET + 3] === 0x4d // M
  );
}

async function readBytes(file: Blob, end?: number): Promise<Uint8Array> {
  const blob = end === undefined || end >= file.size ? file : file.slice(0, end);
  return new Uint8Array(await blob.arrayBuffer());
}

function parseHeader(bytes: Uint8Array, isPartial: boolean): DataSet {
  return parseDicom(bytes, {
    untilTag: Tag.PixelData,
    // Required for Deflated Explicit VR Little Endian: dicom-parser has no
    // browser inflater of its own. It expects the header plus inflated bytes.
    inflater: (array, position) => {
      if (isPartial) throw new NeedsFullFileError();
      const inflated = inflateRaw(array.subarray(position));
      const full = new Uint8Array(position + inflated.length);
      full.set(array.subarray(0, position), 0);
      full.set(inflated, position);
      return full;
    },
  });
}

/** True when an element before the pixel data runs past the end of the buffer. */
function isTruncated(dataSet: DataSet): boolean {
  const size = dataSet.byteArray.length;
  return Object.values(dataSet.elements).some(
    (el) =>
      el.tag !== Tag.PixelData &&
      el.length !== UNDEFINED_LENGTH &&
      !el.hadUndefinedLength &&
      el.dataOffset + el.length > size,
  );
}

/** dicom-parser throws strings, Errors, or `{ exception, dataSet }` wrappers. */
export function describeParseError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'exception' in error) {
    return describeParseError((error as { exception: unknown }).exception);
  }
  return 'Unknown parser error';
}

/**
 * Reads a DICOM P10 file's header (never its pixel data), extracts metadata
 * and decides whether the image can be displayed.
 */
export async function parseDicomFile(file: Blob): Promise<Assessment> {
  if (file.size === 0) {
    return fail('empty-file', 'The file is empty.');
  }

  let bytes: Uint8Array;
  try {
    bytes = await readBytes(file, HEADER_PROBE_BYTES);
  } catch (error) {
    return fail('read-failed', 'The file could not be read from disk.', describeParseError(error));
  }

  if (!hasDicmPrefix(bytes)) {
    return fail('not-dicom', 'Not a DICOM file: the DICOM P10 file header ("DICM") is missing.');
  }

  let dataSet: DataSet | null = null;
  const isPartial = bytes.length < file.size;
  // Length of the complete data set the element offsets refer to. For a
  // partial probe that is the file size (deflated files are never probed);
  // after a full read it is the parsed buffer, which is inflated if deflated.
  let dataSetLength = file.size;

  if (isPartial) {
    try {
      const probe = parseHeader(bytes, true);
      // Reaching the pixel data tag means every header element was complete.
      if (probe.elements[Tag.PixelData]) dataSet = probe;
    } catch {
      // Header is larger than the probe, or deflated; read the whole file.
    }
  }

  if (!dataSet) {
    try {
      if (isPartial) bytes = await readBytes(file);
    } catch (error) {
      return fail('read-failed', 'The file could not be read from disk.', describeParseError(error));
    }
    try {
      dataSet = parseHeader(bytes, false);
    } catch (error) {
      return fail(
        'corrupted',
        'The file is damaged or incomplete and could not be read as DICOM.',
        describeParseError(error),
      );
    }
    if (isTruncated(dataSet)) {
      return fail('corrupted', 'The file is truncated: its header ends unexpectedly.');
    }
    dataSetLength = dataSet.byteArray.length;
  }

  return assessInstance(extractMetadata(dataSet), describePixelData(dataSet), dataSetLength);
}
