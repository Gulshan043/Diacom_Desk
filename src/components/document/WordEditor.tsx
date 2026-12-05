'use client';

// The theme first (the editor, its ribbon and dialogs), then the app's adjustments to it.
import '@syncfusion/ej2-tailwind3-theme/styles/document-editor-container/index.css';
import '@/components/ui/syncfusion-theme.css';
import './word-editor.css';
import { DocumentEditorContainerComponent, Ribbon } from '@syncfusion/ej2-react-documenteditor';
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { setUpSyncfusion } from '@/lib/syncfusion/setup';
import { shapeRibbon } from './ribbon';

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

/** What a page can do with the document. */
export interface WordEditorApi {
  /** The document as SFDT, to save. */
  serialize: () => string;
  /**
   * Adds an SFDT snippet (a key image, a list) as paragraphs of its own after
   * the caret's paragraph, or at the end when the caret was never placed.
   */
  insertSnippet: (sfdt: string) => void;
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
  apiRef: RefObject<WordEditorApi | null>;
  /** The user changed the document (not called while a document is loaded). */
  onChange: () => void;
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
}

type Container = DocumentEditorContainerComponent;

/** The file name Export offers. */
function nameDocument(container: Container | null, name: string): void {
  if (container) container.documentEditor.documentName = name || 'Document';
}

/**
 * Loads a document, puts in its page header and footer, and fills the
 * placeholders the text pass could not. Leaves nothing to undo.
 */
function load(container: Container, { content, fields, header, footer }: WordDocument): void {
  const editor = container.documentEditor;
  if (content) editor.open(content);
  else editor.openBlank();
  if (editor.isReadOnly || !(fields || header || footer)) return;
  if (header || footer) {
    if (header) {
      editor.selection.goToHeader();
      editor.editor.paste(header);
    }
    if (footer) {
      editor.selection.goToFooter();
      editor.editor.paste(footer);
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
  apiRef,
  onChange,
  status,
  ribbonStart,
  ribbonEnd,
  insertTools,
}: WordEditorProps) {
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
  const insertToolsRef = useRef(insertTools);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
    insertToolsRef.current = insertTools;
  });

  useLayoutEffect(() => {
    apiRef.current = {
      serialize: () => containerRef.current?.documentEditor.serialize() ?? '',
      insertSnippet: (sfdt) => {
        const editor = containerRef.current?.documentEditor;
        if (!editor || editor.isReadOnly) return;
        if (caretPlaced.current) editor.selection.moveToParagraphEnd();
        else editor.selection.moveToDocumentEnd();
        editor.editor.onEnter();
        editor.editor.paste(sfdt);
        caretPlaced.current = true;
        editor.focusIn();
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
          editor.open(sfdt);
          editor.selection.moveToDocumentStart();
        } finally {
          loading.current = false;
        }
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
      load(container, doc);
    } finally {
      // Content events of the load itself arrive synchronously; later ones are the user's.
      loading.current = false;
    }
    caretPlaced.current = false;
    if (zoom !== undefined) container.documentEditor.zoomFactor = zoom;
    // Only a new key reloads: `content` alone changes as a draft is saved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.key]);

  useEffect(() => {
    nameDocument(containerRef.current, documentName);
  }, [documentName]);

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
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const container = containerRef.current;
        if (!container || box.clientWidth === 0 || box.clientHeight === 0) return;
        container.resize();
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
      // White, with the controls the page puts in it (globals.css).
      className="word-editor theme-light @container/editor size-full"
      // A click or key in the page places the caret: snippets go there from now on.
      onPointerDown={() => (caretPlaced.current = true)}
      onKeyDown={() => (caretPlaced.current = true)}
    >
      <DocumentEditorContainerComponent
        ref={containerRef}
        height="100%"
        toolbarMode="Ribbon"
        ribbonLayout="Simplified"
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
          if (!loading.current) onChangeRef.current();
        }}
      />
      {statusSlot && status ? createPortal(status, statusSlot) : null}
      {ribbonSlot && ribbonEnd ? createPortal(ribbonEnd, ribbonSlot) : null}
      {ribbonStartSlot && ribbonStart ? createPortal(ribbonStart, ribbonStartSlot) : null}
    </div>
  );
}
