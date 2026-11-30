import { BaseQuickToolbar, RichTextEditor } from '@syncfusion/ej2-react-richtexteditor';

/**
 * Guards for Syncfusion Rich Text Editor (35.2.12) code that assumes the page
 * has a selection range, and throws when it has none ("Cannot read properties
 * of undefined (reading 'startContainer')", "getRangeAt: 0 is not a valid
 * index"). With no range nothing in the editor is selected, so skipping these
 * steps loses nothing.
 *
 * - showPopup (quick toolbars): its own check (`isNOU(selection) &&
 *   selection.rangeCount < 0`) can never be true. It fails when the clicked
 *   image is replaced before its delayed (30 ms) mouse-up handler runs, e.g.
 *   by Ctrl+Z.
 * - selectionChangeHandler and mouseUpHandlerForSelection listen on the whole
 *   document, so they run on every click in the app (the viewer included),
 *   also while the report is hidden.
 *
 * Patched on the prototypes, before any editor is created (its listeners are
 * bound when it renders). Idempotent.
 */

const hasRange = (doc: Document | null | undefined) => ((doc ?? document).getSelection()?.rangeCount ?? 0) > 0;

type Method = (this: unknown, ...args: unknown[]) => unknown;

let installed = false;

export function installEditorGuards(): void {
  if (installed) return;
  installed = true;

  const quickToolbar = BaseQuickToolbar.prototype as unknown as { showPopup: Method };
  const showPopup = quickToolbar.showPopup;
  quickToolbar.showPopup = function (this: unknown, ...args: unknown[]) {
    const target = args[0] as Element | undefined;
    if (!hasRange(target?.ownerDocument)) return undefined;
    return showPopup.apply(this, args);
  };

  // Private in Syncfusion's typings; present on the prototype.
  const editor = RichTextEditor.prototype as unknown as Record<string, Method | undefined>;
  for (const name of ['selectionChangeHandler', 'mouseUpHandlerForSelection']) {
    const original = editor[name];
    if (typeof original !== 'function') continue;
    editor[name] = function (this: unknown, ...args: unknown[]) {
      const input = (this as { inputElement?: HTMLElement }).inputElement;
      if (!hasRange(input?.ownerDocument)) return undefined;
      return original.apply(this, args);
    };
  }
}
