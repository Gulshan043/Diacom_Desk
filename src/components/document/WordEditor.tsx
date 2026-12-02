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
}

export interface WordDocument {
  /** SFDT; empty for a blank document. */
  content: string;
  /** A new key loads `content` again (another document, or changes discarded). */
  key: number;
  /** Placeholders to replace after loading, for those split across runs of text (see fillFields). */
  fields?: Readonly<Record<string, string>>;
}

interface WordEditorProps {
  document: WordDocument;
  /** The document can be read, printed and exported, not changed. */
  readOnly?: boolean;
  /** File name for Export. */
  documentName: string;
  /** Zoom to the page width whenever the editor's size changes (narrow panels). */
  fitWidth?: boolean;
  apiRef: RefObject<WordEditorApi | null>;
  /** The user changed the document (not called while a document is loaded). */
  onChange: () => void;
  /** Shown in the status bar after the zoom: whether the document is saved, a Save button. */
  status?: ReactNode;
}

type Container = DocumentEditorContainerComponent;

/** The file name Export offers. */
function nameDocument(container: Container | null, name: string): void {
  if (container) container.documentEditor.documentName = name || 'Document';
}

/** Loads a document and fills the placeholders the text pass could not. Returns nothing to undo. */
function load(container: Container, { content, fields }: WordDocument): void {
  const editor = container.documentEditor;
  if (content) editor.open(content);
  else editor.openBlank();
  if (fields && !editor.isReadOnly) {
    for (const [token, value] of Object.entries(fields)) {
      editor.search.findAll(token);
      const results = editor.search.searchResults;
      if (results.length > 0) results.replaceAll(value);
    }
    editor.search.searchResults.clear();
    editor.selection.moveToDocumentStart();
    // Filling fields is part of starting the report, not a step to undo.
    editor.editorHistory.clearHistory();
  }
}

export function WordEditor({
  document: doc,
  readOnly = false,
  documentName,
  fitWidth,
  apiRef,
  onChange,
  status,
}: WordEditorProps) {
  const containerRef = useRef<Container>(null);
  /** Where `status` goes: an element of ours at the end of the container's status bar. */
  const [statusSlot, setStatusSlot] = useState<HTMLElement | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const loading = useRef(false);
  /** Whether the user has placed the caret since the document loaded. */
  const caretPlaced = useRef(false);
  const onChangeRef = useRef(onChange);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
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
    if (fitWidth) container.documentEditor.fitPage('FitPageWidth');
    // Only a new key reloads: `content` alone changes as a draft is saved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.key]);

  useEffect(() => {
    nameDocument(containerRef.current, documentName);
  }, [documentName]);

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
        if (fitWidth) container.documentEditor.fitPage('FitPageWidth');
      });
    });
    observer.observe(box);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [fitWidth]);

  return (
    <div
      ref={boxRef}
      className="word-editor size-full"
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
          shapeRibbon(container);
          const slot = document.createElement('div');
          slot.className = 'word-editor-status';
          container.statusBarElement.appendChild(slot);
          setStatusSlot(slot);
        }}
        contentChange={() => {
          if (!loading.current) onChangeRef.current();
        }}
      />
      {statusSlot && status ? createPortal(status, statusSlot) : null}
    </div>
  );
}
