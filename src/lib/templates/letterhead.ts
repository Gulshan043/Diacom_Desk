import { extractZipEntry, readZipEntries } from '@/lib/intake/zip';

/*
 * A document's parts, for importing into a master template: its body, and its
 * own page header and footer (what Word and the editor show at the top and
 * bottom of every page), each as a document of its own, so a letterhead file
 * can fill a master's Header Body and Footer Body at once.
 *
 * SFDT comes in three forms: full key names (sections, blocks,
 * headersFooters), optimized ones (sec, b, hf), and compressed: {"sfdt": the
 * optimized document in a zip, as base64}, which is what the Word Processor
 * server answers. Every part keeps the document's styles, lists, fonts and
 * images, and its first section's page settings.
 */

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The key names of the form a document uses. */
function keysOf(doc: Json) {
  return Array.isArray(doc.sec)
    ? { sections: 'sec', blocks: 'b', headersFooters: 'hf', header: 'h', footer: 'f', firstHeader: 'fph', firstFooter: 'fpf' }
    : {
        sections: 'sections',
        blocks: 'blocks',
        headersFooters: 'headersFooters',
        header: 'header',
        footer: 'footer',
        firstHeader: 'firstPageHeader',
        firstFooter: 'firstPageFooter',
      };
}

/** The document in SFDT of any form, uncompressed; null when it is not a document. */
export async function expandSfdt(sfdt: string): Promise<Json | null> {
  let doc: unknown;
  try {
    doc = JSON.parse(sfdt);
  } catch {
    return null;
  }
  if (!isObject(doc)) return null;
  if (typeof doc.sfdt !== 'string' || 'sections' in doc || 'sec' in doc) return doc;
  try {
    const bytes = Uint8Array.from(atob(doc.sfdt), (char) => char.charCodeAt(0));
    const zip = new Blob([bytes]);
    const entries = await readZipEntries(zip);
    const entry = entries.find((e) => e.path === 'sfdt') ?? entries[0];
    if (!entry) return null;
    const inner: unknown = JSON.parse(await (await extractZipEntry(zip, entry)).text());
    return isObject(inner) ? inner : null;
  } catch {
    return null;
  }
}

/** Whether blocks hold anything to see: text other than spaces, an image or a shape. */
export function hasContent(blocks: unknown): boolean {
  let found = false;
  JSON.stringify(blocks ?? null, (key, value: unknown) => {
    if (found) return undefined;
    if ((key === 'text' || key === 'tlp') && typeof value === 'string' && value.trim()) found = true;
    if ((key === 'imageString' || key === 'img' || key === 'shapeId' || key === 'sid') && value !== undefined && value !== '') found = true;
    return value;
  });
  return found;
}

export interface DocumentParts {
  /** The document without its page headers and footers. */
  body: string;
  /** Its page header as a document of its own; null when it has none (or an empty one). */
  header: string | null;
  /** Its page footer, likewise. */
  footer: string | null;
}

/** Splits a document (SFDT of any form) into its body, page header and page footer; null when it is not a document. */
export async function splitDocument(sfdt: string): Promise<DocumentParts | null> {
  const doc = await expandSfdt(sfdt);
  if (!doc) return null;
  const keys = keysOf(doc);
  const sections = doc[keys.sections];
  if (!Array.isArray(sections) || !sections.every(isObject)) return null;
  const sectionList = sections as Json[];

  const body = { ...doc, [keys.sections]: sectionList.map((section) => ({ ...section, [keys.headersFooters]: {} })) };
  const first = sectionList[0];
  const headersFooters = first && isObject(first[keys.headersFooters]) ? (first[keys.headersFooters] as Json) : {};

  /** The first section's header or footer (on every page, or else on the first) as a document. */
  const part = (...names: string[]): string | null => {
    for (const name of names) {
      const found = headersFooters[name];
      const blocks = isObject(found) ? found[keys.blocks] : undefined;
      if (first && Array.isArray(blocks) && hasContent(blocks)) {
        return JSON.stringify({ ...doc, [keys.sections]: [{ ...first, [keys.blocks]: blocks, [keys.headersFooters]: {} }] });
      }
    }
    return null;
  };

  return {
    body: JSON.stringify(body),
    header: part(keys.header, keys.firstHeader),
    footer: part(keys.footer, keys.firstFooter),
  };
}
