/**
 * Text decoding for attributes affected by Specific Character Set (0008,0005).
 *
 * dicom-parser reads strings byte-per-character, which mangles UTF-8 and
 * non-Latin names. Person names and descriptions are therefore decoded here
 * from their raw bytes with the encoding the file declares.
 */

/** A resolved text encoding; `label: null` means "not declared". */
export interface TextEncodingSpec {
  label: string | null;
  /** ISO 2022 escape sequences must be removed before decoding. */
  stripEscapes: boolean;
}

const DEFINED_TERMS: Record<string, string> = {
  'ISO_IR 6': 'windows-1252',
  'ISO_IR 100': 'windows-1252',
  'ISO_IR 101': 'iso-8859-2',
  'ISO_IR 109': 'iso-8859-3',
  'ISO_IR 110': 'iso-8859-4',
  'ISO_IR 144': 'iso-8859-5',
  'ISO_IR 127': 'iso-8859-6',
  'ISO_IR 126': 'iso-8859-7',
  'ISO_IR 138': 'iso-8859-8',
  'ISO_IR 148': 'iso-8859-9',
  'ISO_IR 203': 'iso-8859-15',
  'ISO_IR 13': 'shift_jis',
  'ISO_IR 166': 'windows-874',
  'ISO_IR 192': 'utf-8',
  GB18030: 'gb18030',
  GBK: 'gbk',
};

const FALLBACK_ENCODING = 'windows-1252';
const ESC = 0x1b;

export function resolveTextEncoding(specificCharacterSet: string | null): TextEncodingSpec {
  const terms = (specificCharacterSet ?? '')
    .split('\\')
    .map((term) => term.trim())
    .filter(Boolean);

  if (terms.length === 0) {
    return { label: null, stripEscapes: false };
  }

  // Multi-byte ISO 2022 code extensions.
  if (terms.some((t) => t === 'ISO 2022 IR 87' || t === 'ISO 2022 IR 159')) {
    return { label: 'iso-2022-jp', stripEscapes: false };
  }
  if (terms.includes('ISO 2022 IR 149')) {
    return { label: 'euc-kr', stripEscapes: true };
  }
  if (terms.includes('ISO 2022 IR 58')) {
    return { label: 'gb18030', stripEscapes: true };
  }

  const first = terms[0] as string;
  const usesCodeExtensions = first.startsWith('ISO 2022 ');
  const normalised = usesCodeExtensions ? first.replace('ISO 2022 IR ', 'ISO_IR ') : first;
  return {
    label: DEFINED_TERMS[normalised] ?? FALLBACK_ENCODING,
    stripEscapes: usesCodeExtensions,
  };
}

const decoders = new Map<string, TextDecoder>();

function getDecoder(label: string, fatal = false): TextDecoder {
  const key = `${label}|${fatal}`;
  let decoder = decoders.get(key);
  if (!decoder) {
    try {
      decoder = new TextDecoder(label, { fatal });
    } catch {
      // The runtime does not know this encoding.
      decoder = new TextDecoder(FALLBACK_ENCODING, { fatal });
    }
    decoders.set(key, decoder);
  }
  return decoder;
}

function stripIso2022Escapes(bytes: Uint8Array): Uint8Array {
  if (!bytes.includes(ESC)) return bytes;
  const out: number[] = [];
  for (let i = 0; i < bytes.length; i++) {
    const byte = bytes[i] as number;
    if (byte !== ESC) {
      out.push(byte);
      continue;
    }
    // ESC, intermediate bytes 0x20-0x2F, one final byte 0x30-0x7E.
    let j = i + 1;
    while (j < bytes.length && (bytes[j] as number) >= 0x20 && (bytes[j] as number) <= 0x2f) j++;
    i = j;
  }
  return Uint8Array.from(out);
}

/** Decodes raw attribute bytes and removes DICOM padding (spaces, NULs). */
export function decodeText(bytes: Uint8Array, encoding: TextEncodingSpec): string {
  const input = encoding.stripEscapes ? stripIso2022Escapes(bytes) : bytes;
  let text: string;
  if (encoding.label === null) {
    // Undeclared: the standard says ASCII, but many files carry UTF-8 anyway.
    try {
      text = getDecoder('utf-8', true).decode(input);
    } catch {
      text = getDecoder(FALLBACK_ENCODING).decode(input);
    }
  } else {
    text = getDecoder(encoding.label).decode(input);
  }
  return text.replace(/[\0 ]+$/, '').replace(/^[\0 ]+/, '');
}
