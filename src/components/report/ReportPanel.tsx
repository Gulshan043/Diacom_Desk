'use client';

import { ImagePlus, ListPlus, PanelRightClose, RotateCcw } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRef, useState, type RefObject } from 'react';
import { Button, IconButton } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { cn } from '@/lib/cn';
import { formatDicomDateShort, formatPersonName } from '@/lib/dicom/format';
import { fieldSearches } from '@/lib/report/fields';
import {
  REPORT_PANEL_MIN_WIDTH,
  clampReportPanelWidth,
  defaultReportPanelWidth,
  maxReportPanelWidth,
  saveReportPanelWidth,
} from '@/lib/report/panelWidth';
import { keyImageForReport, measurementsForReport, startReport } from '@/services/reportService';
import { selectOpenStudy, useViewerStore } from '@/store/viewerStore';
import type { ReportDocumentApi } from './ReportDocument';
import { ReportStart } from './ReportStart';

// The editor is a large library: it loads the first time a report is started or opened, in the browser only.
const ReportDocument = dynamic(() => import('./ReportDocument').then((m) => m.ReportDocument), {
  ssr: false,
  loading: () => <p className="p-4 text-[13px] text-fg-muted">Loading the editor…</p>,
});

/** The CSS variable holding the width the user chose, set on the panel's slot (DicomDeskApp). */
export const REPORT_PANEL_WIDTH_VAR = '--report-panel-width';

/**
 * The panel's width classes, for the panel and its slot: the chosen width,
 * leaving 480px (REPORT_PANEL_RESERVED_WIDTH) for the series column and the
 * image from lg; at most the screen below lg, where it covers the image; the
 * full width on phones.
 */
export const REPORT_PANEL_WIDTH =
  'w-[min(var(--report-panel-width),calc(100vw_-_480px))] max-lg:w-[min(var(--report-panel-width),100vw)] max-sm:w-full';

const viewportWidth = () => (typeof window === 'undefined' ? Number.POSITIVE_INFINITY : window.innerWidth);

/**
 * The panel's left edge: drag it (or focus it and use the arrow keys) to
 * change the panel's width; double-click for the default width. While
 * dragging, the width is written straight to the slot's CSS variable, so the
 * viewer does not re-render on every pointer move; it is kept on release.
 */
function ResizeHandle({ panelRef }: { panelRef: RefObject<HTMLElement | null> }) {
  const width = useViewerStore((s) => s.reportPanelWidth);
  const setWidth = useViewerStore((s) => s.setReportPanelWidth);
  const drag = useRef<{ pointerId: number; startX: number; startWidth: number; width: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  // The slot (SidePanelSlot) carries the width variable that both it and the panel read.
  const slot = () => panelRef.current?.parentElement ?? null;
  /** The width shown now: the chosen one, unless the window is too narrow for it. */
  const shownWidth = () => panelRef.current?.getBoundingClientRect().width ?? width;

  const keep = (next: number) => {
    const clamped = clampReportPanelWidth(next, viewportWidth());
    setWidth(clamped);
    saveReportPanelWidth(clamped);
  };

  const endDrag = () => {
    const current = drag.current;
    if (!current) return;
    drag.current = null;
    setDragging(false);
    delete slot()?.dataset.resizing;
    keep(current.width);
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Report width"
      aria-valuemin={REPORT_PANEL_MIN_WIDTH}
      aria-valuemax={maxReportPanelWidth(viewportWidth())}
      aria-valuenow={Math.min(width, maxReportPanelWidth(viewportWidth()))}
      tabIndex={0}
      title="Drag to resize the report. Double-click for the default width."
      data-dragging={dragging || undefined}
      className="group absolute inset-y-0 left-0 z-10 w-2 cursor-col-resize touch-none outline-none max-sm:hidden"
      onPointerDown={(event) => {
        const target = slot();
        if (event.button !== 0 || !target) return;
        // No text selection, and the pointer stays with the handle wherever it goes.
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        const startWidth = clampReportPanelWidth(shownWidth(), viewportWidth());
        drag.current = { pointerId: event.pointerId, startX: event.clientX, startWidth, width: startWidth };
        target.dataset.resizing = '';
        setDragging(true);
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (!current || event.pointerId !== current.pointerId) return;
        // The panel is on the right: moving left widens it.
        current.width = clampReportPanelWidth(current.startWidth + current.startX - event.clientX, viewportWidth());
        slot()?.style.setProperty(REPORT_PANEL_WIDTH_VAR, `${current.width}px`);
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onDoubleClick={() => keep(defaultReportPanelWidth(viewportWidth()))}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 128 : 32;
        const next =
          event.key === 'ArrowLeft'
            ? shownWidth() + step
            : event.key === 'ArrowRight'
              ? shownWidth() - step
              : event.key === 'Home'
                ? REPORT_PANEL_MIN_WIDTH
                : event.key === 'End'
                  ? maxReportPanelWidth(viewportWidth())
                  : null;
        if (next === null) return;
        event.preventDefault();
        // Home, End and the arrows are also viewer shortcuts (first/last image, rotate); here they size the panel.
        event.stopPropagation();
        keep(next);
      }}
    >
      {/* A line on the panel's edge while hovered, focused or dragged. */}
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-0.5 transition-colors group-hover:bg-accent/60 group-focus-visible:bg-accent group-data-dragging:bg-accent"
      />
    </div>
  );
}

/**
 * The report of the open study, written beside the image in the Document
 * Editor. A new report starts from the standard report or one of the user's
 * report templates, with the patient and exam filled in; it can take the
 * image on screen (key image) and the study's measurements.
 */
export function ReportPanel() {
  const open = useViewerStore((s) => s.isReportPanelOpen);
  const setOpen = useViewerStore((s) => s.setReportPanelOpen);
  const study = useViewerStore(selectOpenStudy);
  const studyUID = study?.studyInstanceUID ?? null;
  const hasDraft = useViewerStore((s) => (studyUID ? studyUID in s.reports : false));
  const showToast = useViewerStore((s) => s.showToast);
  const documentApi = useRef<ReportDocumentApi | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [addingImage, setAddingImage] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  /** Per study, for its new report: the fields and letterhead to put in as it opens, and a counter that remounts it on Start over. */
  const [starts, setStarts] = useState<
    Record<string, { fields?: Record<string, string>; header?: string; footer?: string; run: number }>
  >({});
  // Once opened the editor stays (hidden with the panel), keeping its caret and undo history.
  const [editorLoaded, setEditorLoaded] = useState(open);
  if (open && !editorLoaded) setEditorLoaded(true);

  const start = async (templateId: string | null) => {
    if (!studyUID) return;
    const result = await startReport(studyUID, templateId);
    if (!result.ok) {
      showToast(result.message);
      return;
    }
    // Every spelling of every field, for those the text pass could not fill (split across runs of text).
    const fields = fieldSearches(result.fields);
    setStarts((current) => ({
      ...current,
      [studyUID]: { fields, header: result.header, footer: result.footer, run: (current[studyUID]?.run ?? 0) + 1 },
    }));
    useViewerStore.getState().saveReport(studyUID, result.content);
  };

  const restart = () => {
    setConfirmRestart(false);
    if (!studyUID) return;
    // The open report closes without saving, then the draft goes: back to the choice of template.
    documentApi.current?.discard();
    useViewerStore.getState().discardReport(studyUID);
  };

  const insertKeyImage = async () => {
    setAddingImage(true);
    try {
      const sfdt = await keyImageForReport();
      if (sfdt) documentApi.current?.insertSnippet(sfdt);
    } finally {
      setAddingImage(false);
    }
  };

  const insertMeasurements = () => {
    const sfdt = studyUID && measurementsForReport(studyUID);
    if (sfdt) documentApi.current?.insertSnippet(sfdt);
  };

  const patient = study ? (formatPersonName(study.patientName) ?? study.patientID) : null;
  const subtitle = [patient, study && formatDicomDateShort(study.studyDate)].filter(Boolean).join(' · ');
  const writing = Boolean(study && hasDraft);

  return (
    <aside
      ref={panelRef}
      aria-label="Report"
      className={cn(
        '@container/report relative flex h-full shrink-0 flex-col border-l border-line bg-panel max-lg:shadow-2xl max-lg:shadow-black/60 max-sm:border-l-0',
        REPORT_PANEL_WIDTH,
      )}
    >
      <ResizeHandle panelRef={panelRef} />
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line pr-1.5 pl-4">
        <h2 className="shrink-0 text-[11px] font-semibold tracking-wider text-fg-muted uppercase">Report</h2>
        {subtitle && (
          <span className="min-w-0 truncate text-xs text-fg-faint" title={subtitle}>
            {subtitle}
          </span>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-0.5">
          {writing && (
            <>
              <Button
                variant="ghost"
                size="sm"
                icon={ImagePlus}
                title="Add the image in the active pane, with its measurements"
                aria-label="Add key image"
                disabled={addingImage}
                onClick={() => void insertKeyImage()}
              >
                <span className="max-sm:sr-only @max-[34rem]/report:sr-only">Key image</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon={ListPlus}
                title="Add the measurements drawn on this study"
                aria-label="Add measurements"
                onClick={insertMeasurements}
              >
                <span className="max-sm:sr-only @max-[34rem]/report:sr-only">Measurements</span>
              </Button>
              <IconButton icon={RotateCcw} label="Start over with another template" onClick={() => setConfirmRestart(true)} />
            </>
          )}
          <IconButton icon={PanelRightClose} label="Hide report" onClick={() => setOpen(false)} />
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        {!study ? (
          <p className="p-4 text-[13px] text-fg-muted">Open a study to write its report.</p>
        ) : !hasDraft ? (
          <ReportStart key={study.studyInstanceUID} study={study} onStart={start} />
        ) : (
          editorLoaded && (
            <div className="absolute inset-0">
              <ReportDocument
                key={`${study.studyInstanceUID}:${starts[study.studyInstanceUID]?.run ?? 0}`}
                studyInstanceUID={study.studyInstanceUID}
                fields={starts[study.studyInstanceUID]?.fields}
                header={starts[study.studyInstanceUID]?.header}
                footer={starts[study.studyInstanceUID]?.footer}
                documentName={['Report', patient, formatDicomDateShort(study.studyDate)].filter(Boolean).join(' - ')}
                apiRef={documentApi}
              />
            </div>
          )
        )}
      </div>

      <p className="shrink-0 border-t border-line px-4 py-1.5 text-[11px] leading-4 text-fg-faint">
        The draft is kept while the study is open in this tab, never stored. Print it or export it (File) to keep it.
      </p>

      <ConfirmDialog
        open={confirmRestart}
        title="Start the report over?"
        confirmLabel="Discard and start over"
        tone="danger"
        onCancel={() => setConfirmRestart(false)}
        onConfirm={restart}
      >
        This report&rsquo;s draft is discarded, and you choose a template again.
      </ConfirmDialog>
    </aside>
  );
}
