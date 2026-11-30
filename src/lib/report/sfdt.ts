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

/** US Letter, 1 inch margins: the text is 468pt wide. */
export const TEXT_WIDTH = 468;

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
        sectionFormat: {
          pageWidth: 612,
          pageHeight: 792,
          leftMargin: 72,
          rightMargin: 72,
          topMargin: 72,
          bottomMargin: 72,
        },
        blocks,
        headersFooters: {},
      },
    ],
    characterFormat: { fontFamily: 'Calibri', fontSize: 11 },
    paragraphFormat: { afterSpacing: 6, lineSpacing: 1.08, lineSpacingType: 'Multiple' },
  });
}
