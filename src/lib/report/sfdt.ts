/**
 * A small builder for SFDT, the Syncfusion Document Editor's document format
 * (JSON), for the documents the app writes itself: the standard report and
 * the snippets pasted into a report. Direct formatting only (no named
 * styles), in points. Pure.
 */

export interface CharacterFormat {
  bold?: boolean;
  italic?: boolean;
  fontSize?: number;
  fontColor?: string;
  fontFamily?: string;
}

export interface ParagraphFormat {
  textAlignment?: 'Left' | 'Center' | 'Right' | 'Justify';
  beforeSpacing?: number;
  afterSpacing?: number;
}

type Inline = { text: string; characterFormat?: CharacterFormat } | ImageInline;

interface ImageInline {
  imageString: string;
  width: number;
  height: number;
  name: string;
  alternativeText: string;
}

export interface Paragraph {
  paragraphFormat?: ParagraphFormat;
  characterFormat?: CharacterFormat;
  inlines: Inline[];
}

interface Border {
  lineStyle: 'Single' | 'None';
  lineWidth: number;
  color: string;
}

export interface Table {
  tableFormat: { preferredWidth: number; preferredWidthType: 'Percent'; borders: Record<string, Border> };
  grid: number[];
  rows: {
    /** Required, even empty: the editor reads a row's cells only when the row has a format. */
    rowFormat: Record<string, never>;
    cells: { blocks: Paragraph[]; cellFormat: { cellWidth: number; preferredWidth: number; preferredWidthType: 'Point' } }[];
  }[];
}

export type Block = Paragraph | Table;

/**
 * The page margins of every document, in points: half an inch on each side
 * (Word's "Narrow"). The editor puts them on whatever it opens (withPageMargins).
 */
export const PAGE_MARGINS = { leftMargin: 36, rightMargin: 36, topMargin: 36, bottomMargin: 36 } as const;

/** US Letter less the margins: the text is 540pt wide. */
export const TEXT_WIDTH = 612 - PAGE_MARGINS.leftMargin - PAGE_MARGINS.rightMargin;

export const text = (value: string, format?: CharacterFormat): Inline =>
  format ? { text: value, characterFormat: format } : { text: value };

export function paragraph(inlines: Inline[] | string, format?: ParagraphFormat): Paragraph {
  const runs = typeof inlines === 'string' ? (inlines ? [text(inlines)] : []) : inlines;
  return format ? { paragraphFormat: format, inlines: runs } : { inlines: runs };
}

/** An image in a paragraph of its own; width and height in points. */
export function imageParagraph(src: string, width: number, height: number, alternativeText: string): Paragraph {
  return paragraph([{ imageString: src, width, height, name: 'Key image', alternativeText }]);
}

const thin: Border = { lineStyle: 'Single', lineWidth: 0.5, color: '#BFBFBF' };

/** A table across the text width; `widths` are the columns' shares (they need not add up to 1). */
export function table(rows: Block[][][], widths: number[]): Table {
  const total = widths.reduce((sum, w) => sum + w, 0);
  const grid = widths.map((w) => Math.round((TEXT_WIDTH * w) / total));
  return {
    tableFormat: {
      preferredWidth: 100,
      preferredWidthType: 'Percent',
      borders: { top: thin, left: thin, right: thin, bottom: thin, horizontal: thin, vertical: thin },
    },
    grid,
    rows: rows.map((cells) => ({
      rowFormat: {},
      cells: cells.map((blocks, i) => ({
        blocks: (blocks.length > 0 ? blocks : [paragraph('')]) as Paragraph[],
        cellFormat: { cellWidth: grid[i] ?? 0, preferredWidth: grid[i] ?? 0, preferredWidthType: 'Point' },
      })),
    })),
  };
}

/** A whole document (or a snippet to paste: the same format). */
export function sfdtDocument(blocks: Block[]): string {
  return JSON.stringify({
    sections: [
      {
        sectionFormat: { pageWidth: 612, pageHeight: 792, ...PAGE_MARGINS },
        blocks,
        headersFooters: {},
      },
    ],
    characterFormat: { fontFamily: 'Calibri', fontSize: 11 },
    paragraphFormat: { afterSpacing: 6, lineSpacing: 1.08, lineSpacingType: 'Multiple' },
  });
}

/** The SFDT keys withPageMargins reads and changes, by their full names. */
const FULL_KEYS = {
  sections: 'sections',
  sectionFormat: 'sectionFormat',
  pageWidth: 'pageWidth',
  leftMargin: 'leftMargin',
  rightMargin: 'rightMargin',
  topMargin: 'topMargin',
  bottomMargin: 'bottomMargin',
  blocks: 'blocks',
  rows: 'rows',
  cells: 'cells',
  tableFormat: 'tableFormat',
  rowFormat: 'rowFormat',
  cellFormat: 'cellFormat',
  grid: 'grid',
  leftIndent: 'leftIndent',
  cellWidth: 'cellWidth',
  preferredWidth: 'preferredWidth',
  preferredWidthType: 'preferredWidthType',
  gridBeforeWidth: 'gridBeforeWidth',
  gridBeforeWidthType: 'gridBeforeWidthType',
  gridAfterWidth: 'gridAfterWidth',
  gridAfterWidthType: 'gridAfterWidthType',
} as const;

type SfdtKeys = { [K in keyof typeof FULL_KEYS]: string };

/** The same keys in optimized SFDT (the editor's own). */
const OPTIMIZED_KEYS: SfdtKeys = {
  sections: 'sec',
  sectionFormat: 'secpr',
  pageWidth: 'pw',
  leftMargin: 'lm',
  rightMargin: 'rm',
  topMargin: 'tm',
  bottomMargin: 'bm',
  blocks: 'b',
  rows: 'r',
  cells: 'c',
  tableFormat: 'tblpr',
  rowFormat: 'trpr',
  cellFormat: 'tcpr',
  grid: 'grd',
  leftIndent: 'lin',
  cellWidth: 'cw',
  preferredWidth: 'pw',
  preferredWidthType: 'pwt',
  gridBeforeWidth: 'gbw',
  gridBeforeWidthType: 'gbwt',
  gridAfterWidth: 'gaw',
  gridAfterWidthType: 'gawt',
};

/** The page width and margins the editor assumes when a document leaves them out (US Letter, 1 inch). */
const EDITOR_PAGE_WIDTH = 612;
const EDITOR_MARGIN = 72;

/**
 * Tables at least this share of the text width are fitted to the new text
 * width as the margins change; narrower ones keep their size.
 */
const FIT_SHARE = 0.5;

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const asObject = (value: unknown): Json => (isObject(value) ? value : {});
const asNumber = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
/** A width type of percent (named, or as optimized SFDT numbers it); any other is in points or unused. */
const isPercent = (type: unknown) => type === 'Percent' || type === 1;
const isTable = (block: unknown, k: SfdtKeys): block is Json => isObject(block) && Array.isArray(block[k.rows]);

/** `format` with its `key` (a width in points) times `factor`; unchanged without one. */
function scaled(format: Json, key: string, factor: number): Json {
  const value = asNumber(format[key]);
  return value === null ? format : { ...format, [key]: value * factor };
}

/** `format` with a width of a type that may be percent times `factor`, when it is in points. */
const scaledWidth = (format: Json, key: string, type: string, factor: number) =>
  isPercent(format[type]) ? format : scaled(format, key, factor);

/** A table's width in points: its widest row (its cells and the room before and after them), else its grid. */
function tableWidth(table: Json, k: SfdtKeys): number {
  const rows = (table[k.rows] as unknown[]).filter(isObject);
  const widths = rows.map((row) => {
    const format = asObject(row[k.rowFormat]);
    const room = (key: string, type: string) => (isPercent(format[type]) ? 0 : (asNumber(format[key]) ?? 0));
    const cells = row[k.cells];
    return (Array.isArray(cells) ? cells.filter(isObject) : []).reduce<number>(
      (sum, cell) => sum + (asNumber(asObject(cell[k.cellFormat])[k.cellWidth]) ?? 0),
      room(k.gridBeforeWidth, k.gridBeforeWidthType) + room(k.gridAfterWidth, k.gridAfterWidthType),
    );
  });
  const widest = Math.max(0, ...widths);
  if (widest > 0) return widest;
  const grid = table[k.grid];
  return Array.isArray(grid) ? grid.reduce<number>((sum, w) => sum + (asNumber(w) ?? 0), 0) : 0;
}

/** A table with every width in points times `factor`, its columns and the tables in its cells included. */
function scaleTable(table: Json, factor: number, k: SfdtKeys): Json {
  const out: Json = { ...table };
  const tableFormat = table[k.tableFormat];
  if (isObject(tableFormat)) out[k.tableFormat] = scaledWidth(tableFormat, k.preferredWidth, k.preferredWidthType, factor);
  const grid = table[k.grid];
  if (Array.isArray(grid)) out[k.grid] = grid.map((w) => (asNumber(w) === null ? w : (w as number) * factor));
  out[k.rows] = (table[k.rows] as unknown[]).map((row) => {
    if (!isObject(row)) return row;
    const scaledRow: Json = { ...row };
    const rowFormat = row[k.rowFormat];
    if (isObject(rowFormat)) {
      const before = scaledWidth(rowFormat, k.gridBeforeWidth, k.gridBeforeWidthType, factor);
      scaledRow[k.rowFormat] = scaledWidth(before, k.gridAfterWidth, k.gridAfterWidthType, factor);
    }
    const cells = row[k.cells];
    if (Array.isArray(cells)) {
      scaledRow[k.cells] = cells.map((cell) => {
        if (!isObject(cell)) return cell;
        const scaledCell: Json = { ...cell };
        const cellFormat = cell[k.cellFormat];
        if (isObject(cellFormat)) {
          const preferred = scaledWidth(cellFormat, k.preferredWidth, k.preferredWidthType, factor);
          scaledCell[k.cellFormat] = scaled(preferred, k.cellWidth, factor);
        }
        const blocks = cell[k.blocks];
        if (Array.isArray(blocks)) scaledCell[k.blocks] = blocks.map((b) => (isTable(b, k) ? scaleTable(b, factor, k) : b));
        return scaledCell;
      });
    }
    return scaledRow;
  });
  return out;
}

/**
 * A section's blocks with its tables fitted to the new text width, their
 * columns in proportion: those at least FIT_SHARE of the old text width, so a
 * template's tables span the page as they did (and as Word's do at the same
 * margins when set to fit the window).
 */
function fitTables(blocks: unknown[], oldWidth: number, newWidth: number, k: SfdtKeys): unknown[] {
  return blocks.map((block) => {
    if (!isTable(block, k)) return block;
    const width = tableWidth(block, k);
    if (width <= 0 || width < oldWidth * FIT_SHARE) return block;
    const target = newWidth - (asNumber(asObject(block[k.tableFormat])[k.leftIndent]) ?? 0);
    const fitted = Math.abs(target / width - 1) < 0.001 ? block : scaleTable(block, target / width, k);
    // The editor lays a table out at its own width in points, whatever its cells add up to: that is the target too.
    const format = asObject(fitted[k.tableFormat]);
    const own = asNumber(format[k.preferredWidth]);
    if (isPercent(format[k.preferredWidthType]) || own === null || own <= 0) return fitted;
    return { ...fitted, [k.tableFormat]: { ...format, [k.preferredWidth]: target } };
  });
}

/**
 * A document in SFDT with PAGE_MARGINS on every section, whatever margins it
 * had (an imported Word file keeps its own until then). Where that changes
 * the text width, the section's tables are fitted to it (fitTables); a
 * document already at these margins keeps its tables as they are. Full key
 * names (sections, sectionFormat, leftMargin) or optimized ones (sec, secpr,
 * lm); null for anything else, compressed SFDT included.
 */
export function withPageMargins(sfdt: string): string | null {
  let doc: unknown;
  try {
    doc = JSON.parse(sfdt);
  } catch {
    return null;
  }
  if (!isObject(doc)) return null;
  const k: SfdtKeys = Array.isArray(doc.sec) ? OPTIMIZED_KEYS : FULL_KEYS;
  const sections = doc[k.sections];
  if (!Array.isArray(sections) || !sections.every(isObject)) return null;
  const margins = {
    [k.leftMargin]: PAGE_MARGINS.leftMargin,
    [k.rightMargin]: PAGE_MARGINS.rightMargin,
    [k.topMargin]: PAGE_MARGINS.topMargin,
    [k.bottomMargin]: PAGE_MARGINS.bottomMargin,
  };
  return JSON.stringify({
    ...doc,
    [k.sections]: (sections as Json[]).map((section) => {
      const format = asObject(section[k.sectionFormat]);
      const pageWidth = asNumber(format[k.pageWidth]) ?? EDITOR_PAGE_WIDTH;
      const margin = (key: string) => asNumber(format[key]) ?? EDITOR_MARGIN;
      const oldWidth = pageWidth - margin(k.leftMargin) - margin(k.rightMargin);
      const newWidth = pageWidth - PAGE_MARGINS.leftMargin - PAGE_MARGINS.rightMargin;
      const blocks = section[k.blocks];
      const fitted = Math.abs(newWidth - oldWidth) >= 0.5 && Array.isArray(blocks);
      return {
        ...section,
        ...(fitted ? { [k.blocks]: fitTables(blocks, oldWidth, newWidth, k) } : {}),
        [k.sectionFormat]: { ...format, ...margins },
      };
    }),
  });
}
