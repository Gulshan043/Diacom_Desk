'use client';

import { ImagePlus, ListPlus, PanelRightClose } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useRef, useState, type MouseEvent, type RefObject } from 'react';
import { Button, IconButton } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { formatDicomDateShort, formatPersonName } from '@/lib/dicom/format';
import {
  REPORT_PANEL_DEFAULT_WIDTH,
  REPORT_PANEL_MIN_WIDTH,
  clampReportPanelWidth,
  maxReportPanelWidth,
  saveReportPanelWidth,
} from '@/lib/report/panelWidth';
import { keyImageForReport, measurementsForReport } from '@/services/reportService';
import { selectOpenStudy, useViewerStore } from '@/store/viewerStore';
import type { ReportEditorApi } from './ReportEditor';

// The editor is a large library: it loads the first time the report is opened, in the browser only.
const ReportEditor = dynamic(() => import('./ReportEditor').then((m) => m.ReportEditor), {
  ssr: false,
  loading: () => <p className="p-4 text-[13px] text-fg-muted">Loading the editor…</p>,
});

/** Keeps the caret in the report while a header button is pressed, so inserts land where it was. */
const keepCaret = (event: MouseEvent) => event.preventDefault();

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
      onDoubleClick={() => keep(REPORT_PANEL_DEFAULT_WIDTH)}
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
 * The report of the open study, written beside the image: a rich text editor
 * that starts from a template with the patient and exam, and can take the
 * image on screen (key image) and the study's measurements.
 */
export function ReportPanel() {
  const open = useViewerStore((s) => s.isReportPanelOpen);
  const setOpen = useViewerStore((s) => s.setReportPanelOpen);
  const study = useViewerStore(selectOpenStudy);
  const editorApi = useRef<ReportEditorApi | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [addingImage, setAddingImage] = useState(false);
  // Once opened the editor stays (hidden with the panel), keeping its caret and undo history.
  const [editorLoaded, setEditorLoaded] = useState(open);
  if (open && !editorLoaded) setEditorLoaded(true);

  const insertKeyImage = async () => {
    setAddingImage(true);
    try {
      const html = await keyImageForReport();
      if (html) editorApi.current?.insertHtml(html);
    } finally {
      setAddingImage(false);
    }
  };

  const insertMeasurements = () => {
    const html = study && measurementsForReport(study.studyInstanceUID);
    if (html) editorApi.current?.insertHtml(html);
  };

  const patient = study ? (formatPersonName(study.patientName) ?? study.patientID) : null;
  const subtitle = [patient, study && formatDicomDateShort(study.studyDate)].filter(Boolean).join(' · ');

  return (
    <aside
      ref={panelRef}
      aria-label="Report"
      className={cn(
        'relative flex h-full shrink-0 flex-col border-l border-line bg-panel max-lg:shadow-2xl max-lg:shadow-black/60 max-sm:border-l-0',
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
          <Button
            variant="ghost"
            size="sm"
            icon={ImagePlus}
            title="Add the image in the active pane, with its measurements"
            aria-label="Add key image"
            disabled={!study || addingImage}
            onMouseDown={keepCaret}
            onClick={() => void insertKeyImage()}
          >
            <span className="max-sm:sr-only">Key image</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon={ListPlus}
            title="Add the measurements drawn on this study"
            aria-label="Add measurements"
            disabled={!study}
            onMouseDown={keepCaret}
            onClick={insertMeasurements}
          >
            <span className="max-sm:sr-only">Measurements</span>
          </Button>
          <IconButton icon={PanelRightClose} label="Hide report" onClick={() => setOpen(false)} />
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        {!study ? (
          <p className="p-4 text-[13px] text-fg-muted">Open a study to write its report.</p>
        ) : (
          editorLoaded && (
            <div className="report-editor absolute inset-0">
              <ReportEditor key={study.studyInstanceUID} studyInstanceUID={study.studyInstanceUID} apiRef={editorApi} />
            </div>
          )
        )}
      </div>

      <p className="shrink-0 border-t border-line px-4 py-1.5 text-[11px] leading-4 text-fg-faint">
        The draft is kept while the study is open in this tab, never stored. Print it (or save as PDF) to keep it.
      </p>
    </aside>
  );
}
