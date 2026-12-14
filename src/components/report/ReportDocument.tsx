'use client';

import { Check, PencilLine } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { EditorStatus } from '@/components/document/EditorStatus';
import { NO_FORMAT } from '@/components/document/format';
import { WordEditor, type WordEditorApi } from '@/components/document/WordEditor';
import { cn } from '@/lib/cn';
import { useViewerStore } from '@/store/viewerStore';

/** Saves the draft this long after the last change, so typing does not serialize the document each key. */
const SAVE_DELAY_MS = 1000;

/** The zoom a report opens at, until its page is fitted to the panel's width (and then refitted as it is resized). */
const REPORT_ZOOM = 0.77;

/** The status bar: where the draft is kept, and whether the template it started from has been changed. */
function ReportStatus({ templateEdited }: { templateEdited: boolean | null }) {
  return (
    <>
      <EditorStatus state="draft" />
      {templateEdited !== null && (
        <span
          data-testid="template-status"
          title={
            templateEdited
              ? 'The report has been changed since its template was put in.'
              : 'The report is as its template put it in: nothing changed yet.'
          }
          className={cn(
            'inline-flex h-6 min-w-0 shrink-0 items-center gap-1.5 rounded-md bg-raised px-2 text-xs font-semibold',
            templateEdited ? 'text-warn' : 'text-fg-muted',
          )}
        >
          {templateEdited ? (
            <PencilLine aria-hidden className="size-3 shrink-0" strokeWidth={2.25} />
          ) : (
            <Check aria-hidden className="size-3 shrink-0" strokeWidth={2.25} />
          )}
          <span className="truncate">{templateEdited ? 'Edited' : 'Template unchanged'}</span>
        </span>
      )}
    </>
  );
}

/** What the report panel can do to the report. */
export interface ReportDocumentApi extends Pick<WordEditorApi, 'format' | 'formatState' | 'print' | 'exportDocx'> {
  /**
   * Adds a snippet (key image, measurements) after the caret's paragraph, and
   * saves. The editor takes the focus unless `focus` is false.
   */
  insertSnippet: (sfdt: string, focus?: boolean) => void;
  /** Closes without saving: the draft is being discarded. */
  discard: () => void;
}

/**
 * The report of one study, in the Document Editor (the panel remounts it, by
 * key, for another study or a new start). Opens the study's draft, filling
 * any `fields` the draft still holds as placeholders, and saves the draft to
 * the store as the user pauses and when it closes. Loaded in the browser
 * only, when the report is first opened.
 */
export function ReportDocument({
  studyInstanceUID,
  fields,
  header,
  footer,
  documentName,
  apiRef,
  onKeyImage,
  onKeyImages,
  onMeasurements,
  templateEdited,
  onEdited,
  onLoad,
  compact = false,
  showRibbon = false,
  pageView = false,
  onFormatChange,
}: {
  studyInstanceUID: string;
  fields?: Readonly<Record<string, string>>;
  /** The page header and footer of a new report (its template's letterhead), SFDT. */
  header?: string;
  footer?: string;
  documentName: string;
  apiRef: RefObject<ReportDocumentApi | null>;
  /** Key image, the first button of the Insert tab: adds the image on screen. */
  onKeyImage: () => void;
  /** Key images, in the Insert tab: opens the dialog of the study's captured key images. */
  onKeyImages: () => void;
  /** Measurements, in the Insert tab: adds the study's measurements. */
  onMeasurements: () => void;
  /** Whether the template the report started from has been changed since; null for a report not from a template. */
  templateEdited: boolean | null;
  /** The user changed the report (typed, formatted, added a key image or measurements). */
  onEdited: () => void;
  /** The report has opened in the editor, its letterhead and fields in. */
  onLoad?: () => void;
  /** Phones: see WordEditor's compact, showRibbon, pageView and onFormatChange. */
  compact?: boolean;
  showRibbon?: boolean;
  pageView?: boolean;
  onFormatChange?: () => void;
}) {
  const editorApi = useRef<WordEditorApi | null>(null);
  // The editor owns the document once open; this is only where it starts.
  const [doc] = useState(() => ({
    content: useViewerStore.getState().reports[studyInstanceUID] ?? '',
    key: 1,
    fields,
    header,
    footer,
  }));
  const timer = useRef<number | undefined>(undefined);
  const discarded = useRef(false);
  /**
   * Whether there is anything to keep: a draft or a new start opened, or a
   * change since. A blank report nobody has written in leaves no draft.
   */
  const changed = useRef(Boolean(doc.content || fields || header || footer));
  const scheduleSave = useRef<() => void>(() => undefined);
  const onEditedRef = useRef(onEdited);
  useLayoutEffect(() => {
    onEditedRef.current = onEdited;
  });

  useLayoutEffect(() => {
    const save = () => {
      window.clearTimeout(timer.current);
      if (!changed.current || discarded.current) return;
      const sfdt = editorApi.current?.serialize();
      if (sfdt) useViewerStore.getState().saveReport(studyInstanceUID, sfdt);
    };
    // Fields and letterhead the editor put in as it opened are part of the draft at once.
    if (fields || header || footer) timer.current = window.setTimeout(save, 0);

    apiRef.current = {
      insertSnippet: (sfdt, focus) => {
        editorApi.current?.insertSnippet(sfdt, focus);
        changed.current = true;
        onEditedRef.current();
        save();
      },
      discard: () => {
        discarded.current = true;
        window.clearTimeout(timer.current);
      },
      // Changes the commands make reach onChange, which saves them.
      format: (command) => editorApi.current?.format(command),
      formatState: () => editorApi.current?.formatState() ?? NO_FORMAT,
      print: () => editorApi.current?.print(),
      exportDocx: () => editorApi.current?.exportDocx(),
    };
    scheduleSave.current = () => {
      changed.current = true;
      onEditedRef.current();
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(save, SAVE_DELAY_MS);
    };
    // A layout effect: its cleanup runs before the editor is destroyed, so the document can still be read.
    return () => {
      save();
      apiRef.current = null;
    };
  }, [studyInstanceUID, apiRef, fields, header, footer]);

  return (
    <WordEditor
      document={doc}
      documentName={documentName}
      zoom={REPORT_ZOOM}
      fitWidth
      apiRef={editorApi}
      onChange={() => scheduleSave.current()}
      onLoad={onLoad}
      compact={compact}
      showRibbon={showRibbon}
      pageView={pageView}
      onFormatChange={onFormatChange}
      status={<ReportStatus templateEdited={templateEdited} />}
      insertTools={{
        header: 'Report',
        tools: [
          {
            id: 'key_image',
            text: 'Key image',
            title: 'Add the image in the active pane, with its measurements',
            iconCss: 'e-icons word-editor-icon-key-image',
            onClick: onKeyImage,
          },
          {
            id: 'key_images',
            text: 'Key images',
            title: 'The key images captured from this study, to add to the report',
            iconCss: 'e-icons word-editor-icon-key-images',
            onClick: onKeyImages,
          },
          {
            id: 'measurements',
            text: 'Measurements',
            title: 'Add the measurements drawn on this study',
            iconCss: 'e-icons word-editor-icon-measurements',
            onClick: onMeasurements,
          },
        ],
      }}
    />
  );
}
