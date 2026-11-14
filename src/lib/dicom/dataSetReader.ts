import type { DataSet } from 'dicom-parser';
import { decodeText, resolveTextEncoding, type TextEncodingSpec } from './charset';
import { Tag, type TagKey } from './tags';

/**
 * Typed, null-returning accessors over a dicom-parser DataSet.
 * Absent and empty attributes both read as null (or an empty array).
 */
export interface DataSetReader {
  /** Default-repertoire strings (CS, UI, DA, TM, AS): trimmed, null if empty. */
  string(tag: TagKey): string | null;
  /** Multi-valued default-repertoire strings, e.g. ImageType. */
  strings(tag: TagKey): string[];
  /** Character-set aware text (PN, LO, SH, ST, LT). */
  text(tag: TagKey): string | null;
  /** Integer String (IS). */
  int(tag: TagKey): number | null;
  /** First value of a Decimal String (DS). */
  float(tag: TagKey): number | null;
  /** All values of a Decimal String (DS); non-numeric values are dropped. */
  floats(tag: TagKey): number[];
  /** Unsigned short (US). */
  uint16(tag: TagKey): number | null;
  has(tag: TagKey): boolean;
}

function parseNumber(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

export function createDataSetReader(dataSet: DataSet): DataSetReader {
  let encoding: TextEncodingSpec | undefined;

  /** The element, if it has a value that lies entirely within the buffer. */
  const readable = (tag: TagKey) => {
    const element = dataSet.elements[tag];
    if (!element || element.length === 0) return undefined;
    return element.dataOffset + element.length <= dataSet.byteArray.length ? element : undefined;
  };

  const rawString = (tag: TagKey): string | null => {
    if (!readable(tag)) return null;
    const value = dataSet.string(tag);
    return value === undefined || value === '' ? null : value;
  };

  const values = (tag: TagKey): string[] => {
    const raw = rawString(tag);
    return raw === null ? [] : raw.split('\\').map((v) => v.trim());
  };

  return {
    string: rawString,

    strings: (tag) => values(tag).filter(Boolean),

    text(tag) {
      const element = readable(tag);
      if (!element) return null;
      encoding ??= resolveTextEncoding(rawString(Tag.SpecificCharacterSet));
      const bytes = dataSet.byteArray.subarray(element.dataOffset, element.dataOffset + element.length);
      const decoded = decodeText(bytes, encoding);
      return decoded === '' ? null : decoded;
    },

    int(tag) {
      const first = values(tag)[0];
      if (first === undefined) return null;
      const parsed = parseNumber(first);
      return parsed === null ? null : Math.round(parsed);
    },

    float(tag) {
      const first = values(tag)[0];
      return first === undefined ? null : parseNumber(first);
    },

    floats(tag) {
      return values(tag)
        .map(parseNumber)
        .filter((v): v is number => v !== null);
    },

    uint16(tag) {
      const element = readable(tag);
      if (!element || element.length < 2) return null;
      return dataSet.uint16(tag) ?? null;
    },

    has: (tag) => dataSet.elements[tag] !== undefined,
  };
}
