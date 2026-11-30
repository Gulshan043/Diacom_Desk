'use client';

// The theme first, then the app's adjustments to it.
import '@syncfusion/ej2-tailwind3-theme/styles/rich-text-editor/index.css';
import './report-editor.css';
import { registerLicense } from '@syncfusion/ej2-base';
import {
  HtmlEditor,
  Image,
  Inject,
  Link,
  PasteCleanup,
  QuickToolbar,
  RichTextEditorComponent,
  Table,
  Toolbar,
  ToolbarType,
  type ChangeEventArgs,
  type ImageSettingsModel,
  type ToolbarSettingsModel,
} from '@syncfusion/ej2-react-richtexteditor';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { reportForStudy } from '@/services/reportService';
import { useViewerStore } from '@/store/viewerStore';
import { installEditorGuards } from './editorGuards';

/*
 * Syncfusion Rich Text Editor. The key is inlined at build time (see
 * .env.example); without one the editor still works, under a license banner.
 * This module is only loaded in the browser, when the report is first opened.
 */
const LICENSE_KEY = process.env.NEXT_PUBLIC_SYNCFUSION_LICENSE_KEY;
if (LICENSE_KEY) registerLicense(LICENSE_KEY);
// Before any editor is created: its document listeners are bound when it renders.
installEditorGuards();

const SERVICES = [Toolbar, HtmlEditor, QuickToolbar, Link, Image, Table, PasteCleanup];

const TOOLBAR: ToolbarSettingsModel = {
  // Every tool visible, wrapping onto a second row in the narrow panel.
  type: ToolbarType.MultiRow,
  // The editor scrolls inside the panel; the toolbar stays at its top anyway.
  enableFloating: false,
  items: [
    'Undo',
    'Redo',
    '|',
    'Formats',
    'Bold',
    'Italic',
    'Underline',
    'StrikeThrough',
    '|',
    'OrderedList',
    'UnorderedList',
    'Outdent',
    'Indent',
    'Alignments',
    '|',
    'CreateTable',
    'CreateLink',
    'Image',
    'HorizontalLine',
    '|',
    'ClearFormat',
    'Print',
    'FullScreen',
  ],
};

/** Images from disk are embedded (data: URLs): nothing is uploaded, and the report keeps them. */
const IMAGE_SETTINGS: ImageSettingsModel = { saveFormat: 'Base64' };

/** What the report panel can do to the editor. */
export interface ReportEditorApi {
  /** Inserts HTML at the caret, or at the end of the report when the caret is not in it. */
  insertHtml: (html: string) => void;
}

/**
 * The report of one study (the panel remounts it, by key, for another).
 * Opens with the study's draft or a new report, and saves the draft to the
 * store as the user pauses, when the editor loses focus and when it closes.
 */
export function ReportEditor({
  studyInstanceUID,
  apiRef,
}: {
  studyInstanceUID: string;
  apiRef: RefObject<ReportEditorApi | null>;
}) {
  const editorRef = useRef<RichTextEditorComponent>(null);
  // The editor owns the content once open; this is only where it starts.
  const [initialValue] = useState(() => reportForStudy(studyInstanceUID));

  useLayoutEffect(() => {
    const save = () => {
      const editor = editorRef.current;
      if (editor) useViewerStore.getState().saveReport(studyInstanceUID, editor.getHtml());
    };

    apiRef.current = {
      insertHtml: (html) => {
        const editor = editorRef.current;
        if (!editor) return;
        const editable = editor.inputElement;
        const doc = editable.ownerDocument;
        const selection = doc.getSelection();
        const caret = selection && selection.rangeCount > 0 ? selection.getRangeAt(0).startContainer : null;

        // The paragraph, list or table holding the caret; none when the caret is not in the report.
        let block: Node | null = caret && caret !== editable && editable.contains(caret) ? caret : null;
        while (block && block.parentNode !== editable) block = block.parentNode;

        // Snippets are blocks of their own: in an empty paragraph, else in a new one after the caret's
        // block (never inside a sentence or list item), or at the end of the report.
        let target: Node;
        if (block instanceof HTMLParagraphElement && block.textContent?.trim() === '' && !block.querySelector('img')) {
          target = block;
        } else {
          const paragraph = doc.createElement('p');
          paragraph.append(doc.createElement('br'));
          if (block) (block as ChildNode).after(paragraph);
          else editable.append(paragraph);
          target = paragraph;
        }
        editable.focus();
        const range = doc.createRange();
        range.setStart(target, 0);
        range.collapse(true);
        selection?.removeAllRanges();
        selection?.addRange(range);

        editor.executeCommand('insertHTML', html, { undo: true });
        save();
      },
    };

    // A layout effect: its cleanup runs before the editor component is destroyed, so the content can still be read.
    return () => {
      save();
      apiRef.current = null;
    };
  }, [studyInstanceUID, apiRef]);

  return (
    <RichTextEditorComponent
      ref={editorRef}
      value={initialValue}
      height="100%"
      placeholder="Write the report…"
      toolbarSettings={TOOLBAR}
      insertImageSettings={IMAGE_SETTINGS}
      autoSaveOnIdle
      saveInterval={1000}
      change={(event: ChangeEventArgs) => useViewerStore.getState().saveReport(studyInstanceUID, event.value)}
    >
      <Inject services={SERVICES} />
    </RichTextEditorComponent>
  );
}
