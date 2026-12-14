'use client';

// The theme first (the editor, its ribbon and dialogs), then the app's adjustments to it.
import '@syncfusion/ej2-tailwind3-theme/styles/document-editor-container/index.css';
import '@/components/ui/syncfusion-theme.css';
import './word-editor.css';
import { DocumentEditorContainerComponent, Ribbon } from '@syncfusion/ej2-react-documenteditor';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { PAGE_MARGINS, withPageMargins } from '@/lib/report/sfdt';
import { setUpSyncfusion } from '@/lib/syncfusion/setup';
import { fitImagesInWebLayout } from './fitImages';
import { NO_FORMAT, type FormatCommand, type FormatState } from './format';
import { openHomeTab, shapeRibbon } from './ribbon';

/*
 * Syncfusion Document Editor (Word-like: pages, fonts, ribbon) for report
 * templates and reports. Loaded in the browser only, when first needed. It
 * runs without Syncfusion's server: opening .docx files and pasting formatted
 * text from other applications need that server, so the File menu offers New,
 * Export (.docx, .sfdt, .txt) and Print, and pasted text keeps its formatting
 * only when it was copied inside the editor. The ribbon is trimmed (see
 * ribbon.ts); the status bar under the page shows the page, the layout and
 * the zoom, then what the page passes as `status`.
 */
setUpSyncfusion();
DocumentEditorContainerComponent.Inject(Ribbon);
// Reflowed text (phones) shows images no wider than the screen; they print at their own size.
fitImagesInWebLayout();

/** The ribbon's round bullet: a character of the Symbol font. */
const BULLET = String.fromCharCode(61623);

/** What a page can do with the document. */
export interface WordEditorApi {
  /** The document as SFDT, to save. */
  serialize: () => string;
  /** Applies a FormatCommand to the selection (or the text typed next), without moving the focus. */
  format: (command: FormatCommand) => void;
  formatState: () => FormatState;
  /** Prints the document (or saves it as a PDF, from the print dialog). */
  print: () => void;
  /** Downloads the document as a Word file, named as `documentName`. */
  exportDocx: () => void;
  /**
   * Adds an SFDT snippet (a key image, a list) as paragraphs of its own after
   * the caret's paragraph, or at the end when the caret was never placed.
   * The editor then takes the focus, unless `focus` is false (the snippet
   * came from elsewhere on the page, which keeps it).
   */
  insertSnippet: (sfdt: string, focus?: boolean) => void;
  /** Types text at the caret (a template field). */
  insertText: (value: string) => void;
  /** Replaces the document with an imported one (SFDT): a change of the user's, reported to onChange. */
  replaceDocument: (sfdt: string) => void;
}

/** A button of the page's own in the ribbon's Insert tab. */
export interface InsertTool {
  /** Unique among the page's tools; part of the button's id. */
  id: string;
  text: string;
  /** Its tooltip. */
  title: string;
  /** Icon classes: an icon of the editor's, or one of word-editor.css. */
  iconCss: string;
  onClick: () => void;
}

type RibbonGroup = Parameters<NonNullable<DocumentEditorContainerComponent['ribbon']>['addGroup']>[1];

export interface WordDocument {
  /** SFDT; empty for a blank document. */
  content: string;
  /** A new key loads `content` again (another document, or changes discarded). */
  key: number;
  /** Placeholders to replace after loading, for those split across runs of text (see fillFields). */
  fields?: Readonly<Record<string, string>>;
  /** SFDT to put in the page header after loading (a report's letterhead). */
  header?: string;
  /** SFDT to put in the page footer after loading. */
  footer?: string;
}

interface WordEditorProps {
  document: WordDocument;
  /** The document can be read, printed and exported, not changed. */
  readOnly?: boolean;
  /** File name for Export. */
  documentName: string;
  /** The zoom each document opens at (1 = 100%); the user can change it in the status bar. */
  zoom?: number;
  /**
   * The page fills the editor's width, with a narrow gap each side, as a
   * document opens and as the editor is resized, however narrow (`zoom` is
   * kept only while there is no width to fit). Until the user picks a zoom
   * of their own in the status bar.
   */
  fitWidth?: boolean;
  apiRef: RefObject<WordEditorApi | null>;
  /** The user changed the document (not called while a document is loaded). */
  onChange: () => void;
  /** A document has been loaded (the first, and each new key) and is shown. */
  onLoad?: () => void;
  /** Shown in the status bar after the zoom: whether the document is saved, a Save button. */
  status?: ReactNode;
  /** Shown at the start of the ribbon's tab line, before File: a title for the document. */
  ribbonStart?: ReactNode;
  /** Shown at the right end of the ribbon's tab line (File, Home Tools, Insert, View): the page's own controls. */
  ribbonEnd?: ReactNode;
  /**
   * The page's own buttons, first in the Insert tab, as a group with this
   * header. The buttons are drawn once, as the editor is created; their
   * `onClick` may change.
   */
  insertTools?: { header: string; tools: readonly InsertTool[] };
  /**
   * Phones: the text reflowed to the screen's width at 100% (web layout), so
   * it can be read and written; no ribbon (the page has its own toolbar,
   * using `format`) unless `showRibbon`, and no status bar.
   */
  compact?: boolean;
  /** With `compact`: the full ribbon, for the formatting the page's toolbar leaves out. */
  showRibbon?: boolean;
  /** With `compact`: the document as printed pages, fitted to the width, instead of reflowed text. */
  pageView?: boolean;
  /** The selection or the document changed: what FormatState reports may have too. */
  onFormatChange?: () => void;
}

type Editor = DocumentEditorContainerComponent['documentEditor'];

/** The formatting at the caret, read from the editor. */
function readFormat(editor: Editor): FormatState {
  const character = editor.selection?.characterFormat;
  const paragraph = editor.selection?.paragraphFormat;
  const listId = paragraph?.listId;
  const inList = typeof listId === 'number' && listId >= 0;
  // A numbered list's text is its number ("1."); a bulleted one's, the bullet.
  const numbered = inList && /[0-9a-z]/i.test(paragraph?.listText ?? '');
  return {
    bold: character?.bold === true,
    italic: character?.italic === true,
    underline: Boolean(character?.underline && character.underline !== 'None'),
    bullets: inList && !numbered,
    numbering: numbered,
    canUndo: editor.editorHistory?.canUndo() ?? false,
    canRedo: editor.editorHistory?.canRedo() ?? false,
  };
}

type Container = DocumentEditorContainerComponent;

/** Room around the pages, in CSS pixels: above, between and (beside a page wider than the view) to its left. */
const PAGE_GAP = 12;

/** The parts of the editor's page layout used to fit the page to the width (not in its typings). */
interface EditorLayout {
  documentHelper: {
    pages: { boundingRectangle: { width: number } }[];
    viewerContainer: HTMLElement;
    /** Set while the whole document is laid out again. */
    layout?: { isLayoutWhole?: boolean };
  };
  viewer: { pageLeft: number };
}

/** Where the editor's undo history stands: every change of the user's (an undo too) moves it. */
const historyMark = (editor: Container['documentEditor']): string =>
  `${editor.editorHistory?.undoStack?.length ?? 0}:${editor.editorHistory?.redoStack?.length ?? 0}`;

/**
 * Whether a content change is the editor laying the whole document out
 * again, the user changing nothing: in web layout it does so as the view's
 * width changes (the text reflows), and reports it as a content change.
 */
const isRelayout = (editor: Container['documentEditor'], mark: string | null): boolean =>
  (editor as unknown as EditorLayout).documentHelper.layout?.isLayoutWhole === true && historyMark(editor) === mark;

/**
 * The zoom at which the first page fills the view's width less PAGE_GAP each
 * side (the editor's own fit leaves 40px), or null before there is a page or
 * a width. The editor centres a page in a width that includes its scrollbar.
 */
function pageWidthZoom(container: Container): number | null {
  const layout = container.documentEditor as unknown as EditorLayout;
  const pageWidth = layout.documentHelper.pages[0]?.boundingRectangle.width ?? 0;
  const viewWidth = layout.documentHelper.viewerContainer.clientWidth;
  if (pageWidth <= 0 || viewWidth <= 2 * PAGE_GAP) return null;
  return (viewWidth - 2 * PAGE_GAP) / pageWidth;
}

/** The file name Export offers. */
function nameDocument(container: Container | null, name: string): void {
  if (container) container.documentEditor.documentName = name || 'Document';
}

/**
 * Opens a document with the app's page margins (PAGE_MARGINS), whatever its
 * own. Compressed SFDT (the Word server's answer) is opened as it is, then
 * again from the editor's own SFDT with the margins.
 */
function openDocument(editor: Container['documentEditor'], sfdt: string): void {
  const fitted = withPageMargins(sfdt);
  if (fitted !== null) {
    editor.open(fitted);
    return;
  }
  editor.open(sfdt);
  const opened = withPageMargins(editor.serialize());
  if (opened !== null) editor.open(opened);
}

/**
 * Loads a document, puts in its page header and footer, and fills the
 * placeholders the text pass could not. Leaves nothing to undo.
 */
function load(container: Container, { content, fields, header, footer }: WordDocument, opened: () => void): void {
  const editor = container.documentEditor;
  // Blank documents, here and from File > New, take these margins.
  editor.setDefaultSectionFormat({ ...PAGE_MARGINS });
  if (content) openDocument(editor, content);
  else editor.openBlank();
  // Before the page header and footer are visited: a change of zoom as the ribbon leaves their tab garbles it.
  opened();
  if (editor.isReadOnly || !(fields || header || footer)) return;
  if (header || footer) {
    // With local paste on, Syncfusion's paste reads the pasted section's page format whenever the body is a
    // single block, whether or not the SFDT has one (a letterhead may not), and then fails. Pasting given SFDT
    // does not need local paste: it is off for these two. Set as a plain property: setProperties would drop the
    // editor's pending changes, the zoom set as the document opened among them.
    const localPaste = editor.enableLocalPaste;
    editor.enableLocalPaste = false;
    try {
      if (header) {
        editor.selection.goToHeader();
        editor.editor.paste(header);
      }
      if (footer) {
        editor.selection.goToFooter();
        editor.editor.paste(footer);
      }
    } finally {
      editor.enableLocalPaste = localPaste;
    }
    editor.selection.closeHeaderFooter();
  }
  if (fields) {
    for (const [token, value] of Object.entries(fields)) {
      editor.search.findAll(token);
      const results = editor.search.searchResults;
      if (results.length > 0) results.replaceAll(value);
    }
    editor.search.searchResults.clear();
  }
  editor.selection.moveToDocumentStart();
  // Starting the report (letterhead, fields) is not a step to undo.
  editor.editorHistory.clearHistory();
}

export function WordEditor({
  document: doc,
  readOnly = false,
  documentName,
  zoom,
  fitWidth = false,
  apiRef,
  onChange,
  onLoad,
  status,
  ribbonStart,
  ribbonEnd,
  insertTools,
  compact = false,
  showRibbon = false,
  pageView = false,
  onFormatChange,
}: WordEditorProps) {
  /** Text reflowed to the width (Syncfusion's web layout, "Continuous") rather than pages. */
  const webLayout = compact && !pageView;
  const containerRef = useRef<Container>(null);
  /** Where `status` goes: an element of ours at the end of the container's status bar. */
  const [statusSlot, setStatusSlot] = useState<HTMLElement | null>(null);
  /** Where `ribbonEnd` goes: an element of ours over the right end of the ribbon's tab line. */
  const [ribbonSlot, setRibbonSlot] = useState<HTMLElement | null>(null);
  /** Where `ribbonStart` goes: an element of ours at the start of the tab line, which File and the tabs move aside for. */
  const [ribbonStartSlot, setRibbonStartSlot] = useState<HTMLElement | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const loading = useRef(false);
  /** Whether the user has placed the caret since the document loaded. */
  const caretPlaced = useRef(false);
  const onChangeRef = useRef(onChange);
  const onLoadRef = useRef(onLoad);
  const insertToolsRef = useRef(insertTools);
  const onFormatChangeRef = useRef(onFormatChange);
  // Reflowed text is never fitted: it is as wide as the view already.
  const fitWidthRef = useRef(fitWidth && !webLayout);
  const webLayoutRef = useRef(webLayout);
  /** The zoom last set here; another one is the user's own, which then stays. */
  const zoomSet = useRef<number | null>(null);
  /** The undo history as it stood at the last content change (or load): see isRelayout. */
  const lastHistory = useRef<string | null>(null);
  useLayoutEffect(() => {
    fitWidthRef.current = fitWidth && !webLayout;
    webLayoutRef.current = webLayout;
    onFormatChangeRef.current = onFormatChange;
  });

  /** The zoom a document opens at: 100% for reflowed text, else `zoom`. */
  const openingZoom = (editor: Container['documentEditor']) => {
    if (webLayoutRef.current) editor.zoomFactor = 1;
    else if (zoom !== undefined) editor.zoomFactor = zoom;
  };

  /** With fitWidth: fits the page to the width, unless the user has picked a zoom since the last fit. */
  const fitPage = (container: Container) => {
    const editor = container.documentEditor;
    if (!fitWidthRef.current || editor.zoomFactor !== zoomSet.current) return;
    // The editor's page layout (another for Web Layout) starts pages 30px from the left: this gap instead.
    (editor as unknown as EditorLayout).viewer.pageLeft = PAGE_GAP;
    const fitted = pageWidthZoom(container);
    if (fitted === null) return;
    editor.zoomFactor = fitted;
    zoomSet.current = editor.zoomFactor;
  };

  useLayoutEffect(() => {
    onChangeRef.current = onChange;
    onLoadRef.current = onLoad;
    insertToolsRef.current = insertTools;
  });

  useLayoutEffect(() => {
    apiRef.current = {
      serialize: () => containerRef.current?.documentEditor.serialize() ?? '',
      format: (command) => {
        const editor = containerRef.current?.documentEditor;
        if (!editor || editor.isReadOnly) return;
        const state = readFormat(editor);
        if (command === 'bold') editor.editor.toggleBold();
        else if (command === 'italic') editor.editor.toggleItalic();
        else if (command === 'underline') editor.editor.toggleUnderline('Single');
        // A list again takes the paragraphs out of it, as the ribbon's buttons do.
        else if ((command === 'bullets' && state.bullets) || (command === 'numbering' && state.numbering)) {
          editor.editor.clearList();
        } else if (command === 'bullets') editor.editor.applyBullet(BULLET, 'Symbol');
        else if (command === 'numbering') editor.editor.applyNumbering('%1.', 'Arabic');
        else if (command === 'undo') editor.editorHistory.undo();
        else editor.editorHistory.redo();
        onFormatChangeRef.current?.();
      },
      formatState: () => {
        const editor = containerRef.current?.documentEditor;
        return editor ? readFormat(editor) : NO_FORMAT;
      },
      print: () => containerRef.current?.documentEditor.print(),
      exportDocx: () => {
        const editor = containerRef.current?.documentEditor;
        editor?.save(editor.documentName || 'Document', 'Docx');
      },
      insertSnippet: (sfdt, focus = true) => {
        const editor = containerRef.current?.documentEditor;
        if (!editor || editor.isReadOnly) return;
        if (caretPlaced.current) editor.selection.moveToParagraphEnd();
        else editor.selection.moveToDocumentEnd();
        editor.editor.onEnter();
        editor.editor.paste(sfdt);
        caretPlaced.current = true;
        if (focus) editor.focusIn();
      },
      insertText: (value) => {
        const editor = containerRef.current?.documentEditor;
        if (!editor || editor.isReadOnly) return;
        editor.editor.insertText(value);
        editor.focusIn();
      },
      replaceDocument: (sfdt) => {
        const editor = containerRef.current?.documentEditor;
        if (!editor || editor.isReadOnly) return;
        loading.current = true;
        try {
          openDocument(editor, sfdt);
          editor.selection.moveToDocumentStart();
        } finally {
          loading.current = false;
        }
        lastHistory.current = historyMark(editor);
        caretPlaced.current = false;
        onChangeRef.current();
        editor.focusIn();
      },
    };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef]);

  // A new document: another one opened, a template copied in, or changes discarded.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    loading.current = true;
    try {
      load(container, doc, () => {
        openingZoom(container.documentEditor);
        // A new document fits the width again, whatever zoom the last one had.
        zoomSet.current = container.documentEditor.zoomFactor;
        fitPage(container);
      });
    } finally {
      // Content events of the load itself arrive synchronously; later ones are the user's.
      loading.current = false;
    }
    lastHistory.current = historyMark(container.documentEditor);
    caretPlaced.current = false;
    // A document opens on Home Tools, whatever tab the last one, or visiting its header and footer, left open.
    openHomeTab(container);
    onLoadRef.current?.();
    const frame = requestAnimationFrame(() => openHomeTab(container));
    return () => cancelAnimationFrame(frame);
    // Only a new key reloads: `content` alone changes as a draft is saved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.key]);

  useEffect(() => {
    nameDocument(containerRef.current, documentName);
  }, [documentName]);

  // Reflowed text or pages (the layout itself is the container's layoutType): each at its own zoom.
  const firstLayout = useRef(true);
  useEffect(() => {
    if (firstLayout.current) {
      firstLayout.current = false;
      return;
    }
    const container = containerRef.current;
    if (!container) return;
    const wanted = webLayout ? 'Continuous' : 'Pages';
    const pageWidth = () => (container.documentEditor as unknown as EditorLayout).documentHelper.pages[0]?.boundingRectangle.width;
    const before = pageWidth();
    let frame = 0;
    let frames = 0;
    // The editor lays the document out again a little after its layout changes: the page is measured once it has.
    const settle = () => {
      const editor = container.documentEditor;
      if ((editor.layoutType !== wanted || pageWidth() === before) && ++frames < 60) {
        frame = requestAnimationFrame(settle);
        return;
      }
      openingZoom(editor);
      zoomSet.current = editor.zoomFactor;
      fitPage(container);
    };
    frame = requestAnimationFrame(settle);
    return () => cancelAnimationFrame(frame);
    // openingZoom and fitPage read refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [webLayout]);

  // The ribbon shown or hidden on a phone: the page takes or gives back its room, which the editor measures.
  useEffect(() => {
    const container = containerRef.current;
    if (!container || !compact) return;
    const frame = requestAnimationFrame(() => container.resize());
    return () => cancelAnimationFrame(frame);
  }, [compact, showRibbon]);

  // File and the ribbon's tabs move right by the width of what is at the start of their line (word-editor.css).
  useEffect(() => {
    const slot = ribbonStartSlot;
    const box = boxRef.current;
    if (!slot || !box) return;
    const observer = new ResizeObserver(() => {
      box.style.setProperty('--word-editor-ribbon-start', `${slot.offsetWidth}px`);
    });
    observer.observe(slot);
    return () => observer.disconnect();
  }, [ribbonStartSlot]);

  // The container sizes itself on window resizes only; panels resize without one (and open from width 0).
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    let frame = 0;
    /** Whether the editor was out of sight (its panel hidden): shown again, it opens on Home Tools. */
    let hidden = true;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const container = containerRef.current;
        if (!container) return;
        if (box.clientWidth === 0 || box.clientHeight === 0) {
          hidden = true;
          return;
        }
        // A zoom moves focus into the editor (Syncfusion's): resized while shown, focus stays where it was,
        // on the panel's edge sized with the keyboard, say. The zoom is applied now so it can be given back.
        const focused = hidden ? null : document.activeElement;
        container.resize();
        fitPage(container);
        if (focused instanceof HTMLElement && focused !== document.body) {
          container.documentEditor.dataBind();
          if (focused.isConnected && document.activeElement !== focused) focused.focus({ preventScroll: true });
        }
        if (hidden) openHomeTab(container);
        hidden = false;
      });
    });
    observer.observe(box);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={boxRef}
      // In the app's navy, as Syncfusion's theme around it (syncfusion-theme.css); the page itself stays white.
      className="word-editor @container/editor size-full"
      // Phones: the ribbon and status bar hidden (word-editor.css), the ribbon unless asked for.
      data-compact={compact || undefined}
      data-ribbon={(compact && showRibbon) || undefined}
      // A click or key in the page places the caret: snippets go there from now on.
      onPointerDown={() => (caretPlaced.current = true)}
      onKeyDown={() => (caretPlaced.current = true)}
    >
      <DocumentEditorContainerComponent
        ref={containerRef}
        height="100%"
        toolbarMode="Ribbon"
        ribbonLayout="Simplified"
        layoutType={webLayout ? 'Continuous' : 'Pages'}
        fileMenuItems={['New', 'Export', 'Print']}
        restrictEditing={readOnly}
        showPropertiesPane={false}
        enableLocalPaste
        enableSpellCheck={false}
        created={() => {
          const container = containerRef.current;
          if (!container) return;
          // Before the ribbon is shaped, so the page's buttons keep out of overflow menus like the rest.
          const pageTools = insertToolsRef.current;
          if (pageTools && pageTools.tools.length > 0) {
            const prefix = `${container.element.id}_ribbon_page`;
            const group: RibbonGroup = {
              id: prefix,
              header: pageTools.header,
              collections: [
                {
                  items: pageTools.tools.map((tool) => ({
                    type: 'Button',
                    id: `${prefix}_${tool.id}`,
                    buttonSettings: {
                      content: tool.text,
                      iconCss: tool.iconCss,
                      // The page's handler as it is now.
                      clicked: () => insertToolsRef.current?.tools.find((current) => current.id === tool.id)?.onClick(),
                    },
                    ribbonTooltipSettings: { content: tool.title },
                  })),
                },
              ],
            };
            container.ribbon?.addGroup('Insert', group, 0);
          }
          shapeRibbon(container);
          // Less room above and between the pages than the editor's 20px.
          container.documentEditor.pageGap = PAGE_GAP;
          const slot = document.createElement('div');
          slot.className = 'word-editor-status';
          container.statusBarElement.appendChild(slot);
          setStatusSlot(slot);
          // The ribbon's tabs (and its tab line) are drawn by Syncfusion's ribbon, positioned relative to it.
          const tabs = container.ribbon?.ribbon.element.querySelector(':scope > .e-ribbon-tab');
          if (tabs) {
            const end = document.createElement('div');
            end.className = 'word-editor-ribbon-end';
            tabs.appendChild(end);
            setRibbonSlot(end);
            const start = document.createElement('div');
            start.className = 'word-editor-ribbon-start';
            tabs.appendChild(start);
            setRibbonStartSlot(start);
          }
        }}
        contentChange={() => {
          const editor = containerRef.current?.documentEditor;
          const relayout = editor ? isRelayout(editor, lastHistory.current) : false;
          if (editor) lastHistory.current = historyMark(editor);
          if (!loading.current && !relayout) onChangeRef.current();
          onFormatChangeRef.current?.();
        }}
        selectionChange={() => onFormatChangeRef.current?.()}
      />
      {statusSlot && status ? createPortal(status, statusSlot) : null}
      {ribbonSlot && ribbonEnd ? createPortal(ribbonEnd, ribbonSlot) : null}
      {ribbonStartSlot && ribbonStart ? createPortal(ribbonStart, ribbonStartSlot) : null}
    </div>
  );
}
