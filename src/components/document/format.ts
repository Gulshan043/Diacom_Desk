/*
 * The formatting a page's own controls apply to the Document Editor (a
 * phone's toolbar, in place of the ribbon), and what they show. Apart from
 * WordEditor, so those controls can be drawn before the editor's large
 * library has loaded.
 */

export type FormatCommand = 'bold' | 'italic' | 'underline' | 'bullets' | 'numbering' | 'undo' | 'redo';

/** The formatting at the caret, and whether there is anything to undo or redo. */
export interface FormatState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  bullets: boolean;
  numbering: boolean;
  canUndo: boolean;
  canRedo: boolean;
}

export const NO_FORMAT: FormatState = {
  bold: false,
  italic: false,
  underline: false,
  bullets: false,
  numbering: false,
  canUndo: false,
  canRedo: false,
};

/** Whether two states show the same: the controls need not be drawn again. */
export const sameFormat = (a: FormatState, b: FormatState): boolean =>
  (Object.keys(a) as (keyof FormatState)[]).every((key) => a[key] === b[key]);
