'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Toast } from '@/components/app/Toast';
import { EditorLoading } from '@/components/document/EditorLoading';
import { NO_FORMAT, sameFormat, type FormatState } from '@/components/document/format';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { PHONE_QUERY, useMediaQuery } from '@/hooks/useMediaQuery';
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
import { keyImageForReport, measurementsForReport, receiveKeyImages, startReport } from '@/services/reportService';
import { selectHasReportDraft, selectOpenStudy, useViewerStore } from '@/store/viewerStore';
import type { ReportDocumentApi } from './ReportDocument';
import { ReportHeader, STANDARD_REPORT } from './ReportHeader';
import { ReportActionsSheet, ReportFormatBar, ReportInsertBar } from './ReportPhoneControls';

// The editor is a large library: it loads the first time a report is started or opened, in the browser only.
const ReportDocument = dynamic(() => import('./ReportDocument').then((m) => m.ReportDocument), {
  ssr: false,
  loading: () => <EditorLoading label="Loading the editor…" />,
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
 *
 * On a phone the report covers the image, and is laid out for a finger: Back
 * to the image (the draft is kept), the patient always in sight, the
 * template, then the image, key images and measurements to add as labelled
 * buttons; the text reflowed to the screen at 100% (the printed pages on
 * request); the formatting at the bottom, above the keyboard, the full ribbon
 * behind All tools; the report's name, printing, export and discarding in a
 * sheet. Messages show over the report.
 */
export function ReportPanel() {
  const open = useViewerStore((s) => s.isReportPanelOpen);
  const setOpen = useViewerStore((s) => s.setReportPanelOpen);
  const study = useViewerStore(selectOpenStudy);
  const studyUID = study?.studyInstanceUID ?? null;
  const hasDraft = useViewerStore((s) => selectHasReportDraft(s, studyUID));
  const showToast = useViewerStore((s) => s.showToast);
  const setKeyImagesOpen = useViewerStore((s) => s.setKeyImagesOpen);
  const keyImageCount = useViewerStore((s) => (studyUID ? (s.keyImages[studyUID]?.length ?? 0) : 0));
  const measurementCount = useViewerStore((s) =>
    studyUID
      ? s.measurements.filter((m) => m.instanceId && s.instances[m.instanceId]?.metadata.studyInstanceUID === studyUID).length
      : 0,
  );
  const isPhone = useMediaQuery(PHONE_QUERY);
  /** Phones: the editor's full ribbon shown, for what the formatting bar leaves out. */
  const [allTools, setAllTools] = useState(false);
  /** Phones: the report as printed pages rather than text reflowed to the screen. */
  const [pageView, setPageView] = useState(false);
  const [actionsOpen, setActionsOpen] = useState(false);
  // The sheet is a phone's: turned to a wider screen, it goes.
  if (actionsOpen && !isPhone) setActionsOpen(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  /** Phones: the formatting at the caret, for the formatting bar. */
  const [format, setFormat] = useState<FormatState>(NO_FORMAT);
  const formatFrame = useRef(0);
  const documentApi = useRef<ReportDocumentApi | null>(null);
  const panelRef = useRef<HTMLElement>(null);
  /** A key image is being captured: another click waits for it. */
  const addingImage = useRef(false);
  /** Another template chosen while a report is being written: starting it over waits for a yes. */
  const [pendingTemplate, setPendingTemplate] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  /**
   * A report starting from a template: fetched, then opened in the editor,
   * which shows a loader until the new report (a run after `fromRun`) is in.
   */
  const [starting, setStarting] = useState<{ studyUID: string; templateId: string; fromRun: number } | null>(null);
  /** Counts starts: one overtaken by a later choice is dropped as its template arrives. */
  const startCount = useRef(0);
  /**
   * Per study, for its new report: the template it started from, the fields
   * and letterhead to put in as it opens, and a counter that remounts it on a
   * new start.
   */
  const [starts, setStarts] = useState<
    Record<string, { templateId?: string; fields?: Record<string, string>; header?: string; footer?: string; run: number }>
  >({});
  /**
   * Per study, whether its report has been changed since it started (from a
   * template or blank). Unknown (a draft from before the panel was last
   * mounted) counts as changed, so nothing is discarded without asking.
   */
  const [edited, setEdited] = useState<Record<string, boolean>>({});
  /** Per study, the report's name the user gave; the patient's until then. */
  const [names, setNames] = useState<Record<string, string>>({});
  const isEdited = Boolean(studyUID && hasDraft && (edited[studyUID] ?? true));
  /** Whether the report started from a template (the standard report too): its status shows whether it was changed. */
  const fromTemplate = Boolean(studyUID && hasDraft && starts[studyUID]?.templateId);
  const isStarting = studyUID !== null && starting?.studyUID === studyUID;
  // Once opened the editor stays (hidden with the panel), keeping its caret and undo history.
  const [editorLoaded, setEditorLoaded] = useState(open);
  if (open && !editorLoaded) setEditorLoaded(true);

  /** Starts the report from a template (null: the standard report), replacing any draft once the new one is ready. */
  const start = async (templateId: string | null) => {
    if (!studyUID) return;
    const startId = ++startCount.current;
    setStarting({ studyUID, templateId: templateId ?? STANDARD_REPORT, fromRun: starts[studyUID]?.run ?? 0 });
    const result = await startReport(studyUID, templateId);
    // Another template was chosen meanwhile: the report starts from that one instead.
    if (startId !== startCount.current) return;
    if (!result.ok) {
      setStarting(null);
      showToast(result.message);
      return;
    }
    // A report being written closes without saving: the new one takes its place.
    documentApi.current?.discard();
    // Every spelling of every field, for those the text pass could not fill (split across runs of text).
    const fields = fieldSearches(result.fields);
    setStarts((current) => ({
      ...current,
      [studyUID]: {
        templateId: templateId ?? STANDARD_REPORT,
        fields,
        header: result.header,
        footer: result.footer,
        run: (current[studyUID]?.run ?? 0) + 1,
      },
    }));
    setEdited((current) => ({ ...current, [studyUID]: false }));
    useViewerStore.getState().saveReport(studyUID, result.content);
  };

  /**
   * The template dropdown: starts the report at once, unless changes to it would be lost: then after a yes.
   * While a report is starting, another choice takes its place (the report on screen is going anyway).
   */
  const chooseTemplate = (templateId: string) => {
    if (!studyUID) return;
    const shown = starting && isStarting ? starting.templateId : hasDraft ? starts[studyUID]?.templateId : undefined;
    if (templateId === shown) return;
    if (isEdited && !isStarting) setPendingTemplate(templateId);
    else void start(templateId === STANDARD_REPORT ? null : templateId);
  };

  const restart = () => {
    const templateId = pendingTemplate;
    setPendingTemplate(null);
    if (templateId) void start(templateId === STANDARD_REPORT ? null : templateId);
  };

  /** Close: with changes made to the report, first asks whether to keep its draft or discard it. */
  const close = () => {
    if (isEdited) setConfirmClose(true);
    else setOpen(false);
  };

  /** Phones: Back to the image. The draft is kept without asking; Discard is in the report's actions. */
  const back = () => {
    setOpen(false);
    if (isEdited) showToast('Report draft kept. Tap Report to carry on.');
  };

  const keepAndClose = () => {
    setConfirmClose(false);
    setOpen(false);
    showToast('Report closed. Its draft is kept: open the report to carry on.');
  };

  /** The open report closes without saving, the draft goes, and a blank report takes its place. */
  const discard = () => {
    if (!studyUID) return;
    documentApi.current?.discard();
    useViewerStore.getState().discardReport(studyUID);
    setStarts((current) => ({ ...current, [studyUID]: { run: (current[studyUID]?.run ?? 0) + 1 } }));
    setEdited((current) => ({ ...current, [studyUID]: false }));
    showToast('Report discarded.');
  };

  const discardAndClose = () => {
    setConfirmClose(false);
    setOpen(false);
    discard();
  };

  /**
   * Adds the image on screen. The editor takes the focus, unless `focus` is
   * false (a phone, where it would bring up the keyboard): a message then says
   * it is in.
   */
  const insertKeyImage = async (focus = true) => {
    if (addingImage.current) return;
    addingImage.current = true;
    try {
      const sfdt = await keyImageForReport();
      if (!sfdt) return;
      documentApi.current?.insertSnippet(sfdt, focus);
      if (!focus) showToast('Image added to the report.');
    } finally {
      addingImage.current = false;
    }
  };

  // Key images from the Key images dialog, whether or not the panel shows; the focus stays where it is.
  useEffect(
    () =>
      receiveKeyImages((sfdt) => {
        const api = documentApi.current;
        api?.insertSnippet(sfdt, false);
        return api !== null;
      }),
    [],
  );

  /** Adds the study's measurements; `focus` as for insertKeyImage. */
  const insertMeasurements = (focus = true) => {
    const sfdt = studyUID && measurementsForReport(studyUID);
    if (!sfdt) return;
    documentApi.current?.insertSnippet(sfdt, focus);
    if (!focus) showToast('Measurements added to the report.');
  };

  /** Reads the formatting at the caret once a frame at most: the editor reports every move of the caret. */
  const readFormat = useCallback(() => {
    cancelAnimationFrame(formatFrame.current);
    formatFrame.current = requestAnimationFrame(() => {
      const next = documentApi.current?.formatState() ?? NO_FORMAT;
      setFormat((current) => (sameFormat(current, next) ? current : next));
    });
  }, []);
  useEffect(() => () => cancelAnimationFrame(formatFrame.current), []);

  /** On a phone: whether the editor can take a command (loaded, and no new report starting). */
  const editorReady = Boolean(study && editorLoaded && !isStarting);

  const patient = study ? (formatPersonName(study.patientName) ?? study.patientID) : null;
  /** The report's name until the user gives another: the patient's. */
  const defaultName = patient ?? '';
  const reportName = (studyUID ? names[studyUID] : undefined) ?? defaultName;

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
      <ReportHeader
        study={study ?? null}
        // The template being started shows at once; the field waits until its report is in.
        templateId={
          starting && isStarting ? starting.templateId : studyUID && hasDraft ? (starts[studyUID]?.templateId ?? null) : null
        }
        onTemplate={chooseTemplate}
        name={reportName}
        defaultName={defaultName}
        onName={(name) => studyUID && setNames((current) => ({ ...current, [studyUID]: name }))}
        onClose={isPhone ? back : close}
        compact={isPhone}
        onMore={() => setActionsOpen(true)}
      />

      {isPhone && study && (
        <ReportInsertBar
          keyImages={keyImageCount}
          measurements={measurementCount}
          disabled={!editorReady}
          onKeyImage={() => void insertKeyImage(false)}
          onKeyImages={() => setKeyImagesOpen(true)}
          onMeasurements={() => insertMeasurements(false)}
        />
      )}

      <div className="relative min-h-0 flex-1">
        {!study ? (
          <p className="p-4 text-[13px] text-fg-muted">Open a study to write its report.</p>
        ) : (
          // A blank report until a template is chosen in the dropdown above (or the user just writes).
          editorLoaded && (
            // While another report starts, the one on screen can be neither typed in nor clicked.
            <div className="absolute inset-0" inert={isStarting}>
              <ReportDocument
                key={`${study.studyInstanceUID}:${starts[study.studyInstanceUID]?.run ?? 0}`}
                studyInstanceUID={study.studyInstanceUID}
                fields={starts[study.studyInstanceUID]?.fields}
                header={starts[study.studyInstanceUID]?.header}
                footer={starts[study.studyInstanceUID]?.footer}
                documentName={
                  reportName.trim() ||
                  ['Report', patient, formatDicomDateShort(study.studyDate)].filter(Boolean).join(' - ')
                }
                apiRef={documentApi}
                onKeyImage={() => void insertKeyImage()}
                onKeyImages={() => setKeyImagesOpen(true)}
                onMeasurements={() => insertMeasurements()}
                compact={isPhone}
                showRibbon={allTools}
                pageView={pageView}
                onFormatChange={isPhone ? readFormat : undefined}
                templateEdited={fromTemplate ? isEdited : null}
                onEdited={() => {
                  if (!edited[study.studyInstanceUID]) setEdited((current) => ({ ...current, [study.studyInstanceUID]: true }));
                }}
                onLoad={() => {
                  if (isPhone) readFormat();
                  const run = starts[study.studyInstanceUID]?.run ?? 0;
                  // The report started is in (not one opened while its template was being fetched).
                  setStarting((current) =>
                    current && current.studyUID === study.studyInstanceUID && run <= current.fromRun ? current : null,
                  );
                }}
              />
            </div>
          )
        )}
        {isStarting && <EditorLoading label="Loading the template…" />}
        {/* On a phone the report covers the image, where messages normally show. */}
        {isPhone && open && <Toast inReport />}
      </div>

      {isPhone && study && (
        <ReportFormatBar
          state={format}
          disabled={!editorReady}
          allTools={allTools}
          onFormat={(command) => documentApi.current?.format(command)}
          onAllTools={() => setAllTools((shown) => !shown)}
        />
      )}

      {isPhone && (
        <ReportActionsSheet
          open={actionsOpen && Boolean(study)}
          onClose={() => setActionsOpen(false)}
          name={reportName}
          defaultName={defaultName}
          onName={(name) => studyUID && setNames((current) => ({ ...current, [studyUID]: name }))}
          templateEdited={fromTemplate ? isEdited : null}
          pageView={pageView}
          onPageView={setPageView}
          onPrint={() => documentApi.current?.print()}
          onExport={() => documentApi.current?.exportDocx()}
          onDiscard={() => setConfirmDiscard(true)}
        />
      )}

      <ConfirmDialog
        open={pendingTemplate !== null}
        title="Start the report over with this template?"
        confirmLabel="Discard and start over"
        tone="danger"
        onCancel={() => setPendingTemplate(null)}
        onConfirm={restart}
      >
        This report&rsquo;s draft is discarded, and a new report starts from the chosen template.
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmClose}
        title="Close the report?"
        confirmLabel="Keep draft"
        alternative={{ label: 'Discard', tone: 'danger', onSelect: discardAndClose }}
        onCancel={() => setConfirmClose(false)}
        onConfirm={keepAndClose}
      >
        Keep the draft to carry on later (it stays while this study is open in this tab), or discard it and start from a
        blank report next time.
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmDiscard}
        title="Discard this report?"
        confirmLabel="Discard report"
        tone="danger"
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => {
          setConfirmDiscard(false);
          discard();
        }}
      >
        Everything written in it goes, and a blank report takes its place. This cannot be undone.
      </ConfirmDialog>
    </aside>
  );
}
