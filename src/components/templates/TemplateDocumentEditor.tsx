'use client';

// The theme first (the editor, its ribbon and dialogs), then the app's adjustments to it.
import '@syncfusion/ej2-tailwind3-theme/styles/document-editor-container/index.css';
import '@/components/ui/syncfusion-theme.css';
import './template-editor.css';
import { DocumentEditorContainerComponent, Ribbon } from '@syncfusion/ej2-react-documenteditor';
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { setUpSyncfusion } from '@/lib/syncfusion/setup';

/*
 * Syncfusion Document Editor (Word-like: pages, fonts, ribbon). Loaded in the
 * browser only, when a template is first opened. It runs without
 * Syncfusion's server: opening .docx files and pasting formatted text from
 * other applications need that server, so the File menu offers New, Export
 * (.docx, .sfdt, .txt) and Print, and pasted text keeps formatting only when
 * it was copied inside the editor.
 */
setUpSyncfusion();
DocumentEditorContainerComponent.Inject(Ribbon);

/** The file name Export offers. */
function nameDocument(container: DocumentEditorContainerComponent | null, name: string): void {
  if (container) container.documentEditor.documentName = name || 'Template';
}

/** What the template page can do with the document. */
export interface TemplateDocumentApi {
  /** The document as SFDT, to save. */
  serialize: () => string;
}

interface TemplateDocumentEditorProps {
  /** SFDT to show; empty for a blank document. Loaded again whenever `contentKey` changes. */
  content: string;
  contentKey: number;
  /** View mode: the document can be read, printed and exported, not changed. */
  readOnly: boolean;
  /** File name for Export. */
  documentName: string;
  apiRef: RefObject<TemplateDocumentApi | null>;
  /** The user changed the document (not called while a document is loaded). */
  onChange: () => void;
}

export function TemplateDocumentEditor({ content, contentKey, readOnly, documentName, apiRef, onChange }: TemplateDocumentEditorProps) {
  const containerRef = useRef<DocumentEditorContainerComponent>(null);
  const loading = useRef(false);
  const onChangeRef = useRef(onChange);
  useLayoutEffect(() => {
    onChangeRef.current = onChange;
  });

  useLayoutEffect(() => {
    apiRef.current = {
      serialize: () => containerRef.current?.documentEditor.serialize() ?? '',
    };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef]);

  // A new document: the template opened, a master copied in, or changes discarded.
  useEffect(() => {
    const editor = containerRef.current?.documentEditor;
    if (!editor) return;
    loading.current = true;
    try {
      if (content) editor.open(content);
      else editor.openBlank();
    } finally {
      // Content events of the load itself arrive synchronously; later ones are the user's.
      loading.current = false;
    }
    // Only a new key reloads: `content` alone changes with every render of a saved draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentKey]);

  useEffect(() => {
    nameDocument(containerRef.current, documentName);
  }, [documentName]);

  return (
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
      contentChange={() => {
        if (!loading.current) onChangeRef.current();
      }}
    />
  );
}
