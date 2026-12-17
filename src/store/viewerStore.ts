import { create } from 'zustand';
import type { Measurement } from '@/lib/cornerstone/measurements';
import type { ViewState } from '@/lib/cornerstone/stackViewport';
import { DEFAULT_PRIMARY_TOOL, type PrimaryTool } from '@/lib/cornerstone/toolPlan';
import { groupInstances } from '@/lib/dicom/groupInstances';
import { mprEligibility } from '@/lib/dicom/mpr';
import { SINGLE_LAYOUT, assignSeriesToPanes, clampLayout, paneCount, type GridLayout } from '@/lib/layout';
import { REPORT_PANEL_MIN_WIDTH, loadReportPanelWidth } from '@/lib/report/panelWidth';
import type { DicomInstance, DicomSeries, DicomStudy, Orientation } from '@/types/dicom';
import type { IntakeBatchResult, IntakeIssue, IntakePhase } from '@/types/intake';

export type EngineState =
  | { status: 'idle' }
  | { status: 'initializing' }
  | {
      status: 'ready';
      backend: 'gpu' | 'cpu';
      renderer: string | null;
      softwareRasterizer: boolean;
    }
  | { status: 'failed'; message: string };

export interface AppError {
  title: string;
  message: string;
}

export interface IntakeState {
  status: 'idle' | 'running';
  phase: IntakePhase;
  processed: number;
  total: number;
}

/**
 * What the user can do about files that cannot be read:
 * - reconnect: allow the browser to read a picked folder or file again
 * - relink: locate a picked folder or file that was moved or renamed
 * - reimport: choose files again that were opened without folder access
 */
export interface SourceAction {
  kind: 'reconnect' | 'relink' | 'reimport';
  sourceId: string;
  sourceName: string;
}

/** What a viewport is doing. Pixel data itself lives in Cornerstone. */
export type ViewportState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; view: ViewState; notice: string | null }
  | { status: 'error'; message: string; action?: SourceAction };

/** The study list (home) or the viewer for the open study. */
/** The study list, the viewer, or the report templates page. */
export type AppView = 'studies' | 'viewer' | 'templates';

/**
 * How a key image was taken: a rectangle of the image, the whole image (alone
 * or with the patient details shown over it), or an outline drawn around a part.
 */
export type KeyImageKind = 'selection' | 'full' | 'details' | 'freeform';

/** A key image captured from a pane: a JPEG to add to the study's report, and its caption. */
export interface KeyImage {
  id: string;
  kind: KeyImageKind;
  /** A data: URL. */
  src: string;
  /** In pixels. */
  width: number;
  height: number;
  /** e.g. "Key image: Sag T2, image 3 of 20". */
  caption: string;
  /** The image it was taken from (its pane's star shows it captured); null if not known. */
  instanceId: string | null;
}

/** A measurement plus the instance it was drawn on (null if not loaded here). */
export interface ImageMeasurement extends Measurement {
  instanceId: string | null;
}

/** One image pane of the viewer layout. */
export interface PaneState {
  seriesUID: string | null;
  /** Index into the series' instanceIds that should be displayed. */
  imageIndex: number;
  /** The instance on screen in this pane. */
  instanceId: string | null;
  viewport: ViewportState;
}

export const EMPTY_PANE: PaneState = { seriesUID: null, imageIndex: 0, instanceId: null, viewport: { status: 'idle' } };

/** One reformatted plane of MPR, as Cornerstone last reported it. */
export interface MprPlaneState {
  /** 0-based slice through the volume, along this plane's normal. */
  sliceIndex: number;
  sliceCount: number;
  view: ViewState;
  /** The plane's screen orientation (right, then down), for the edge labels. */
  orientation: Orientation | null;
}

export type MprLoad =
  | { status: 'loading'; loaded: number; total: number }
  | { status: 'ready' }
  | { status: 'error'; message: string };

/** Multiplanar reconstruction of one series: axial, sagittal and coronal planes. */
export interface MprState {
  seriesUID: string;
  load: MprLoad;
  /** The plane that keyboard and toolbar commands act on (0 axial, 1 sagittal, 2 coronal). */
  activePlane: number;
  /** Per plane, null until Cornerstone has drawn it. */
  planes: (MprPlaneState | null)[];
}

const openedMpr = (series: DicomSeries): MprState => ({
  seriesUID: series.seriesInstanceUID,
  load: { status: 'loading', loaded: 0, total: series.instanceIds.length },
  activePlane: 0,
  planes: [null, null, null],
});

const emptyPanes = (layout: GridLayout): PaneState[] => Array.from({ length: paneCount(layout) }, () => EMPTY_PANE);

interface ViewerState {
  /** Accepted instances keyed by SOP Instance UID. Metadata only, never pixel data. */
  instances: Record<string, DicomInstance>;
  /** Instance ids in the order they were loaded. */
  instanceOrder: string[];
  /** Studies and series derived from `instances`, each series in display order. */
  studies: DicomStudy[];
  /** Files rejected or skipped during intake, across all batches. */
  issues: IntakeIssue[];
  ignoredFileCount: number;
  intake: IntakeState;

  /** Rows and columns of image panes. */
  layout: GridLayout;
  /** One entry per pane, row by row. The source of truth for what each pane shows. */
  panes: PaneState[];
  /** The pane that keyboard, toolbar and series-panel commands act on. */
  activePane: number;

  /*
   * The active pane, projected for everything that follows "the" image (the
   * metadata panel, toolbar, shortcuts). Written only by `project`.
   */
  selectedSeriesUID: string | null;
  /** Index into the selected series' instanceIds that should be displayed. */
  currentImageIndex: number;
  /** The instance shown in the active pane (drives the metadata panel). */
  selectedInstanceId: string | null;
  viewport: ViewportState;

  /** MPR of a series, shown instead of the panes while set. The panes are kept for when it closes. */
  mpr: MprState | null;

  /** Tool on the left mouse button, as last reported by Cornerstone. */
  activeTool: PrimaryTool;
  /** Every measurement in the session, mirrored from Cornerstone's annotation state. */
  measurements: ImageMeasurement[];

  view: AppView;

  /** Save the study list in this browser (IndexedDB) so it survives a reload. Signed-in users only. */
  rememberStudies: boolean;
  /**
   * The signed-in user's saved study list is still being read (from the page
   * load until it is listed, or until it is known there is none): the study
   * list shows it is loading rather than empty.
   */
  isRestoringLibrary: boolean;
  /**
   * Changes when files that could not be read may be readable now (access
   * renewed, folder relinked, files imported again): panes and previews retry.
   */
  fileAccessRevision: number;

  /** Cine mode: its control bar is shown over the image, and the active pane can play through its series. */
  isCineOpen: boolean;
  isCinePlaying: boolean;
  cineFps: number;
  isSeriesPanelOpen: boolean;
  isMetadataPanelOpen: boolean;
  /** The report editor beside the image, for writing the open study's report. */
  isReportPanelOpen: boolean;
  /** The report panel's width as the user chose it, in CSS pixels (the layout may show it narrower). */
  reportPanelWidth: number;
  /**
   * Report drafts (SFDT, the Document Editor's format) keyed by Study Instance UID. Kept for the session
   * only, like the images: they hold patient details and are never stored.
   */
  reports: Record<string, string>;
  /**
   * Key images captured from the panes, keyed by Study Instance UID, oldest
   * first: kept to add to the study's report whenever wanted. For the session
   * only, like the drafts.
   */
  keyImages: Record<string, KeyImage[]>;
  /** The Key images dialog: the open study's key images, to add to its report or delete. */
  isKeyImagesOpen: boolean;
  isImportReportOpen: boolean;
  /** The upload dialog: drop or choose files, folders and ZIP archives. */
  isUploadDialogOpen: boolean;
  engine: EngineState;
  error: AppError | null;
  /** A short message shown for a moment (e.g. why a tapped button is unavailable). */
  toast: string | null;
}

/*
 * Pane actions take an optional `pane`; without it they act on the active
 * pane. Each viewport passes its own index.
 */
interface ViewerActions {
  beginIntake: (total: number) => void;
  setIntakeProgress: (processed: number, total: number, phase?: IntakePhase) => void;
  /** Merges a finished intake batch into the dataset and regroups it. */
  completeIntake: (result: IntakeBatchResult) => void;
  abortIntake: () => void;
  /** Opens a loaded study in the viewer, its series spread over the panes (unless it is already shown). */
  openStudy: (studyInstanceUID: string) => void;
  showStudyList: () => void;
  /** Shows the report templates page (the open studies stay loaded). */
  showTemplates: () => void;
  /** Shows a series in a pane (the active one by default) and makes that pane active. */
  selectSeries: (seriesInstanceUID: string, pane?: number) => void;
  /** Shows a specific instance: in the pane already showing its series, or the active one. */
  showInstance: (instanceId: string) => void;
  /** Requests another image of a pane's series. */
  setCurrentImageIndex: (index: number, pane?: number) => void;
  setViewportLoading: (pane?: number) => void;
  /** Called by a viewport once an image is on screen. */
  setViewportDisplayed: (index: number, view: ViewState, notice: string | null, pane?: number) => void;
  /** Called when Cornerstone itself changed the image (e.g. wheel scrolling). */
  syncDisplayedImage: (index: number, view: ViewState, pane?: number) => void;
  /** Called when window/level, zoom, pan or inversion changed. */
  updateView: (view: ViewState, pane?: number) => void;
  setViewportError: (message: string, pane?: number, action?: SourceAction) => void;
  /** Adds instances restored from the saved library (those not already loaded). */
  restoreLibrary: (instances: readonly DicomInstance[]) => void;
  setRememberStudies: (remember: boolean) => void;
  setRestoringLibrary: (restoring: boolean) => void;
  bumpFileAccessRevision: () => void;
  setActivePane: (pane: number) => void;
  /** Changes the number of panes. Remaining panes keep their series; new ones take unseen series of the study. */
  setLayout: (layout: GridLayout) => void;
  /** Opens MPR for a series (the active pane's by default) if it can be reconstructed. */
  openMpr: (seriesInstanceUID?: string) => void;
  closeMpr: () => void;
  setMprLoad: (load: MprLoad) => void;
  setMprPlane: (plane: number, state: MprPlaneState) => void;
  setActiveMprPlane: (plane: number) => void;
  setActiveTool: (tool: PrimaryTool) => void;
  setMeasurements: (measurements: ImageMeasurement[]) => void;
  setCineOpen: (open: boolean) => void;
  setCinePlaying: (playing: boolean) => void;
  setCineFps: (fps: number) => void;
  setSeriesPanelOpen: (open: boolean) => void;
  toggleSeriesPanel: () => void;
  setMetadataPanelOpen: (open: boolean) => void;
  toggleMetadataPanel: () => void;
  setReportPanelOpen: (open: boolean) => void;
  toggleReportPanel: () => void;
  setReportPanelWidth: (width: number) => void;
  /** Keeps a study's report draft. */
  saveReport: (studyInstanceUID: string, sfdt: string) => void;
  /** Forgets a study's report draft, to start it again. */
  discardReport: (studyInstanceUID: string) => void;
  /** Keeps a key image of a study (one still loaded). */
  addKeyImage: (studyInstanceUID: string, image: KeyImage) => void;
  /**
   * Puts a key image in place of those taken from the same image (where the
   * first of them was; the others go), or adds it when there are none.
   */
  replaceKeyImage: (studyInstanceUID: string, image: KeyImage) => void;
  removeKeyImage: (studyInstanceUID: string, id: string) => void;
  /** Removes the key images taken from an image. */
  removeKeyImagesOf: (studyInstanceUID: string, instanceId: string) => void;
  setKeyImagesOpen: (open: boolean) => void;
  setImportReportOpen: (open: boolean) => void;
  setUploadDialogOpen: (open: boolean) => void;
  setEngineState: (engine: EngineState) => void;
  setError: (error: AppError | null) => void;
  showToast: (message: string | null) => void;
  /** Removes every loaded instance and issue and returns to the study list. The layout is kept. */
  resetDataset: () => void;
  /** Removes one study's instances (and their measurements) from the session. */
  removeStudy: (studyInstanceUID: string) => void;
}

export type ViewerStore = ViewerState & ViewerActions;

/** The pane fields and their projection onto the active-pane fields. */
function project(
  panes: PaneState[],
  activePane: number,
): Pick<
  ViewerState,
  'panes' | 'activePane' | 'selectedSeriesUID' | 'currentImageIndex' | 'selectedInstanceId' | 'viewport'
> {
  const active = Math.min(Math.max(0, activePane), Math.max(0, panes.length - 1));
  const pane = panes[active] ?? EMPTY_PANE;
  return {
    panes,
    activePane: active,
    selectedSeriesUID: pane.seriesUID,
    currentImageIndex: pane.imageIndex,
    selectedInstanceId: pane.instanceId,
    viewport: pane.viewport,
  };
}

const replacePane = (panes: readonly PaneState[], index: number, next: PaneState): PaneState[] =>
  panes.map((pane, i) => (i === index ? next : pane));

const emptyDataset = {
  instances: {},
  instanceOrder: [],
  studies: [],
  issues: [],
  ignoredFileCount: 0,
  measurements: [],
  reports: {},
  keyImages: {},
  isKeyImagesOpen: false,
  isImportReportOpen: false,
  isUploadDialogOpen: false,
  view: 'studies',
} satisfies Partial<ViewerState>;

const idleIntake: IntakeState = { status: 'idle', phase: 'reading', processed: 0, total: 0 };

export function findSeries(studies: readonly DicomStudy[], seriesInstanceUID: string | null): DicomSeries | null {
  if (!seriesInstanceUID) return null;
  for (const study of studies) {
    const series = study.series.find((s) => s.seriesInstanceUID === seriesInstanceUID);
    if (series) return series;
  }
  return null;
}

/** A pane showing the first image of `series` (or nothing). */
function paneFor(series: DicomSeries | null): PaneState {
  if (!series) return EMPTY_PANE;
  return {
    seriesUID: series.seriesInstanceUID,
    imageIndex: 0,
    instanceId: series.instanceIds[0] ?? null,
    viewport: { status: 'loading' },
  };
}

export const selectSelectedSeries = (s: ViewerState) => findSeries(s.studies, s.selectedSeriesUID);

/**
 * Why the series cannot be shown in MPR, or null when it can. A string (not
 * an object) so components can select it without re-rendering on every change.
 */
/** Cine speed range, in frames per second. */
export const CINE_MIN_FPS = 1;
export const CINE_MAX_FPS = 60;
export const DEFAULT_CINE_FPS = 10;

/** Cine plays the active pane's series: it needs at least two images, and is off in MPR. */
export const selectCanCine = (s: ViewerState): boolean =>
  s.mpr === null && (selectPaneSeries(s, s.activePane)?.instanceIds.length ?? 0) > 1;

export function selectMprUnavailableReason(s: ViewerState, seriesInstanceUID: string | null): string | null {
  const series = findSeries(s.studies, seriesInstanceUID);
  if (!series) return 'Select a series to reconstruct.';
  const instances = series.instanceIds.flatMap((id) => s.instances[id] ?? []);
  const result = mprEligibility(instances);
  return result.ok ? null : result.reason;
}

export const selectPaneSeries = (s: ViewerState, pane: number) => findSeries(s.studies, s.panes[pane]?.seriesUID ?? null);

/** How many key images were taken from the image a pane shows (its star is highlighted then). */
export function selectPaneKeyImageCount(s: ViewerState, pane: number): number {
  const instanceId = s.panes[pane]?.instanceId;
  const series = selectPaneSeries(s, pane);
  if (!instanceId || !series) return 0;
  return s.keyImages[series.studyInstanceUID]?.filter((k) => k.instanceId === instanceId).length ?? 0;
}

/** Whether a study's report has a draft kept: one started (from a template or blank) and not discarded. */
export const selectHasReportDraft = (s: ViewerState, studyInstanceUID: string | null | undefined): boolean =>
  studyInstanceUID != null && studyInstanceUID in s.reports;

/** The study shown in the active pane, or else in any pane. */
export function selectOpenStudy(s: ViewerState): DicomStudy | undefined {
  const uids = [s.selectedSeriesUID, ...s.panes.map((p) => p.seriesUID)];
  for (const uid of uids) {
    const series = findSeries(s.studies, uid);
    if (series) return s.studies.find((st) => st.studyInstanceUID === series.studyInstanceUID);
  }
  return undefined;
}

export const useViewerStore = create<ViewerStore>()((set) => {
  /** Applies `update` to one pane (the active one by default). */
  const setPane = (pane: number | undefined, update: (current: PaneState, state: ViewerStore) => PaneState | null) =>
    set((state) => {
      const index = pane ?? state.activePane;
      const current = state.panes[index];
      if (!current) return {};
      const next = update(current, state);
      return next ? project(replacePane(state.panes, index, next), state.activePane) : {};
    });

  return {
    ...emptyDataset,
    mpr: null,
    layout: SINGLE_LAYOUT,
    ...project(emptyPanes(SINGLE_LAYOUT), 0),
    intake: idleIntake,
    isCineOpen: false,
    isCinePlaying: false,
    cineFps: DEFAULT_CINE_FPS,
    isSeriesPanelOpen: true,
    // Closed by default so the image gets the width; the toolbar opens it.
    isMetadataPanelOpen: false,
    isReportPanelOpen: false,
    reportPanelWidth: loadReportPanelWidth(),
    activeTool: DEFAULT_PRIMARY_TOOL,
    engine: { status: 'idle' },
    error: null,
    toast: null,
    rememberStudies: false,
    // Who is signed in, and so whether there is a list to restore, is found out as the page loads.
    isRestoringLibrary: true,
    fileAccessRevision: 0,

    beginIntake: (total) => set({ intake: { status: 'running', phase: 'reading', processed: 0, total }, error: null }),

    setIntakeProgress: (processed, total, phase = 'reading') =>
      set({ intake: { status: 'running', phase, processed, total } }),

    completeIntake: (result) =>
      set((state) => {
        const instances = { ...state.instances };
        const added: string[] = [];
        for (const instance of result.instances) {
          instances[instance.id] = instance;
          added.push(instance.id);
        }
        const studies = added.length > 0 ? groupInstances(Object.values(instances)) : state.studies;
        // Imports land on the study list; open panes keep their image, wherever it moved in its series.
        const panes = state.panes.map((pane) => {
          const series = findSeries(studies, pane.seriesUID);
          if (!series) return pane;
          const index = pane.instanceId ? series.instanceIds.indexOf(pane.instanceId) : -1;
          return { ...pane, imageIndex: Math.max(0, index) };
        });
        return {
          instances,
          instanceOrder: [...state.instanceOrder, ...added],
          studies,
          issues: [...state.issues, ...result.issues],
          ignoredFileCount: state.ignoredFileCount + result.ignoredCount,
          intake: idleIntake,
          ...project(panes, state.activePane),
        };
      }),

    openStudy: (studyInstanceUID) =>
      set((state) => {
        const study = state.studies.find((s) => s.studyInstanceUID === studyInstanceUID);
        if (!study) return {};
        const shown = state.panes.findIndex((p) => study.series.some((s) => s.seriesInstanceUID === p.seriesUID));
        if (shown >= 0) {
          const activeShowsStudy = study.series.some((s) => s.seriesInstanceUID === state.selectedSeriesUID);
          return { view: 'viewer', mpr: null, ...project(state.panes, activeShowsStudy ? state.activePane : shown) };
        }
        // Spread the study's series over the panes, in order.
        const panes = state.panes.map((_, i) => paneFor(study.series[i] ?? null));
        return { view: 'viewer', mpr: null, ...project(panes, 0) };
      }),

    showStudyList: () => set({ view: 'studies', isImportReportOpen: false, mpr: null, isCineOpen: false, isCinePlaying: false }),

    showTemplates: () => set({ view: 'templates', isImportReportOpen: false, mpr: null, isCineOpen: false, isCinePlaying: false }),

    abortIntake: () => set({ intake: idleIntake }),

    selectSeries: (seriesInstanceUID, pane) =>
      set((state) => {
        const index = pane ?? state.activePane;
        const current = state.panes[index];
        const series = findSeries(state.studies, seriesInstanceUID);
        if (!current || !series) return {};
        const mpr = !state.mpr
          ? null
          : state.mpr.seriesUID === seriesInstanceUID
            ? state.mpr
            : selectMprUnavailableReason(state, seriesInstanceUID) === null
              ? openedMpr(series)
              : null;
        if (current.seriesUID === seriesInstanceUID) {
          return { mpr, ...(index === state.activePane ? {} : project(state.panes, index)) };
        }
        return { mpr, ...project(replacePane(state.panes, index, paneFor(series)), index) };
      }),

    showInstance: (instanceId) =>
      set((state) => {
        const instance = state.instances[instanceId];
        if (!instance) return {};
        const series = findSeries(state.studies, instance.metadata.seriesInstanceUID);
        if (!series) return {};
        const showing = state.panes.findIndex((p) => p.seriesUID === series.seriesInstanceUID);
        const index = showing >= 0 ? showing : state.activePane;
        const current = state.panes[index] ?? EMPTY_PANE;
        const next: PaneState = {
          ...current,
          seriesUID: series.seriesInstanceUID,
          imageIndex: Math.max(0, series.instanceIds.indexOf(instanceId)),
          instanceId,
        };
        // A measurement lives on an original image: show it in the panes.
        return { view: 'viewer', mpr: null, ...project(replacePane(state.panes, index, next), index) };
      }),

    setCurrentImageIndex: (index, pane) =>
      setPane(pane, (current, state) => {
        const series = findSeries(state.studies, current.seriesUID);
        if (!series || index < 0 || index >= series.instanceIds.length) return null;
        return { ...current, imageIndex: index };
      }),

    setViewportLoading: (pane) => setPane(pane, (current) => ({ ...current, viewport: { status: 'loading' } })),

    setViewportDisplayed: (index, view, notice, pane) =>
      setPane(pane, (current, state) => {
        const series = findSeries(state.studies, current.seriesUID);
        return {
          ...current,
          imageIndex: index,
          instanceId: series?.instanceIds[index] ?? current.instanceId,
          viewport: { status: 'ready', view, notice },
        };
      }),

    syncDisplayedImage: (index, view, pane) =>
      setPane(pane, (current, state) => {
        const instanceId = findSeries(state.studies, current.seriesUID)?.instanceIds[index];
        if (!instanceId) return null;
        return { ...current, imageIndex: index, instanceId, viewport: { status: 'ready', view, notice: null } };
      }),

    updateView: (view, pane) =>
      setPane(pane, (current) =>
        current.viewport.status === 'ready' ? { ...current, viewport: { ...current.viewport, view } } : null,
      ),

    setViewportError: (message, pane, action) =>
      setPane(pane, (current) => ({
        ...current,
        viewport: action ? { status: 'error', message, action } : { status: 'error', message },
      })),

    restoreLibrary: (restored) =>
      set((state) => {
        const added = restored.filter((instance) => !state.instances[instance.id]);
        if (added.length === 0) return {};
        const instances = { ...state.instances };
        for (const instance of added) instances[instance.id] = instance;
        return {
          instances,
          instanceOrder: [...state.instanceOrder, ...added.map((i) => i.id)],
          studies: groupInstances(Object.values(instances)),
        };
      }),

    setRememberStudies: (remember) => set({ rememberStudies: remember }),

    setRestoringLibrary: (restoring) => set({ isRestoringLibrary: restoring }),

    bumpFileAccessRevision: () => set((state) => ({ fileAccessRevision: state.fileAccessRevision + 1 })),

    setActivePane: (pane) =>
      set((state) => (pane === state.activePane || !state.panes[pane] ? {} : project(state.panes, pane))),

    setLayout: (requested) =>
      set((state) => {
        const layout = clampLayout(requested);
        const count = paneCount(layout);
        const study = selectOpenStudy(state);
        const assigned = assignSeriesToPanes(
          state.panes.map((p) => p.seriesUID),
          study?.series.map((s) => s.seriesInstanceUID) ?? [],
          count,
        );
        const panes = assigned.map((uid, i) => {
          const existing = state.panes[i];
          return existing && existing.seriesUID === uid ? existing : paneFor(findSeries(state.studies, uid));
        });
        return { layout, mpr: null, ...project(panes, state.activePane < count ? state.activePane : 0) };
      }),

    openMpr: (seriesInstanceUID) =>
      set((state) => {
        const uid = seriesInstanceUID ?? state.selectedSeriesUID;
        const series = findSeries(state.studies, uid);
        if (!series || selectMprUnavailableReason(state, uid) !== null) return {};
        if (state.mpr?.seriesUID === series.seriesInstanceUID) return {};
        return { mpr: openedMpr(series) };
      }),

    closeMpr: () => set({ mpr: null }),

    setMprLoad: (load) => set((state) => (state.mpr ? { mpr: { ...state.mpr, load } } : {})),

    setMprPlane: (plane, planeState) =>
      set((state) =>
        state.mpr && plane >= 0 && plane < state.mpr.planes.length
          ? { mpr: { ...state.mpr, planes: state.mpr.planes.map((p, i) => (i === plane ? planeState : p)) } }
          : {},
      ),

    setActiveMprPlane: (plane) =>
      set((state) =>
        state.mpr && plane !== state.mpr.activePlane && plane >= 0 && plane < state.mpr.planes.length
          ? { mpr: { ...state.mpr, activePlane: plane } }
          : {},
      ),

    setActiveTool: (tool) => set({ activeTool: tool }),

    setMeasurements: (measurements) => set({ measurements }),

    // Closing the bar stops playback; playing needs the bar.
    setCineOpen: (open) => set(open ? { isCineOpen: true } : { isCineOpen: false, isCinePlaying: false }),

    setCinePlaying: (playing) => set(playing ? { isCineOpen: true, isCinePlaying: true } : { isCinePlaying: false }),

    setCineFps: (fps) => set({ cineFps: fps }),

    setSeriesPanelOpen: (open) => set({ isSeriesPanelOpen: open }),

    toggleSeriesPanel: () => set((state) => ({ isSeriesPanelOpen: !state.isSeriesPanelOpen })),

    // One panel at a time on the right (metadata or report), so the image keeps its width.
    setMetadataPanelOpen: (open) => set(open ? { isMetadataPanelOpen: true, isReportPanelOpen: false } : { isMetadataPanelOpen: false }),

    toggleMetadataPanel: () =>
      set((state) =>
        state.isMetadataPanelOpen ? { isMetadataPanelOpen: false } : { isMetadataPanelOpen: true, isReportPanelOpen: false },
      ),

    setReportPanelOpen: (open) => set(open ? { isReportPanelOpen: true, isMetadataPanelOpen: false } : { isReportPanelOpen: false }),

    toggleReportPanel: () =>
      set((state) =>
        state.isReportPanelOpen ? { isReportPanelOpen: false } : { isReportPanelOpen: true, isMetadataPanelOpen: false },
      ),

    setReportPanelWidth: (width) => set({ reportPanelWidth: Math.max(REPORT_PANEL_MIN_WIDTH, Math.round(width)) }),

    saveReport: (studyInstanceUID, sfdt) =>
      set((state) =>
        // A study removed meanwhile (its editor saving as it closes) gets no draft back.
        state.reports[studyInstanceUID] === sfdt || !state.studies.some((s) => s.studyInstanceUID === studyInstanceUID)
          ? {}
          : { reports: { ...state.reports, [studyInstanceUID]: sfdt } },
      ),

    discardReport: (studyInstanceUID) =>
      set((state) => {
        if (!(studyInstanceUID in state.reports)) return {};
        const reports = { ...state.reports };
        delete reports[studyInstanceUID];
        return { reports };
      }),

    addKeyImage: (studyInstanceUID, image) =>
      set((state) =>
        state.studies.some((s) => s.studyInstanceUID === studyInstanceUID)
          ? { keyImages: { ...state.keyImages, [studyInstanceUID]: [...(state.keyImages[studyInstanceUID] ?? []), image] } }
          : {},
      ),

    replaceKeyImage: (studyInstanceUID, image) =>
      set((state) => {
        if (!state.studies.some((s) => s.studyInstanceUID === studyInstanceUID)) return {};
        const images = state.keyImages[studyInstanceUID] ?? [];
        const source = image.instanceId;
        const first = source === null ? -1 : images.findIndex((k) => k.instanceId === source);
        const next =
          first < 0
            ? [...images, image]
            : images.flatMap((k, i) => (i === first ? [image] : k.instanceId === source ? [] : [k]));
        return { keyImages: { ...state.keyImages, [studyInstanceUID]: next } };
      }),

    removeKeyImage: (studyInstanceUID, id) =>
      set((state) => {
        const images = state.keyImages[studyInstanceUID];
        if (!images?.some((image) => image.id === id)) return {};
        return { keyImages: { ...state.keyImages, [studyInstanceUID]: images.filter((image) => image.id !== id) } };
      }),

    removeKeyImagesOf: (studyInstanceUID, instanceId) =>
      set((state) => {
        const images = state.keyImages[studyInstanceUID];
        if (!images?.some((image) => image.instanceId === instanceId)) return {};
        return {
          keyImages: { ...state.keyImages, [studyInstanceUID]: images.filter((image) => image.instanceId !== instanceId) },
        };
      }),

    setKeyImagesOpen: (open) => set({ isKeyImagesOpen: open }),

    setImportReportOpen: (open) => set({ isImportReportOpen: open }),
    setUploadDialogOpen: (open) => set({ isUploadDialogOpen: open }),

    setEngineState: (engine) => set({ engine }),

    setError: (error) => set({ error }),

    showToast: (message) => set({ toast: message }),

    resetDataset: () =>
      set((state) => ({
        ...emptyDataset,
        mpr: null,
        ...project(emptyPanes(state.layout), 0),
        intake: idleIntake,
        isCineOpen: false,
        isCinePlaying: false,
        error: null,
      })),

    removeStudy: (studyInstanceUID) =>
      set((state) => {
        const study = state.studies.find((s) => s.studyInstanceUID === studyInstanceUID);
        if (!study) return {};
        const removed = new Set(study.series.flatMap((s) => s.instanceIds));
        const removedSeries = new Set(study.series.map((s) => s.seriesInstanceUID));
        const instances = { ...state.instances };
        for (const id of removed) delete instances[id];
        const panes = state.panes.map((p) => (p.seriesUID && removedSeries.has(p.seriesUID) ? EMPTY_PANE : p));
        const reports = { ...state.reports };
        delete reports[studyInstanceUID];
        const keyImages = { ...state.keyImages };
        delete keyImages[studyInstanceUID];
        return {
          instances,
          reports,
          keyImages,
          instanceOrder: state.instanceOrder.filter((id) => !removed.has(id)),
          studies: state.studies.filter((s) => s !== study),
          measurements: state.measurements.filter((m) => !m.instanceId || !removed.has(m.instanceId)),
          ...project(panes, state.activePane),
          ...(state.mpr && removedSeries.has(state.mpr.seriesUID) && { mpr: null }),
          // With nothing left on screen, the viewer has nothing to show.
          ...(state.view === 'viewer' && panes.every((p) => p.seriesUID === null) && { view: 'studies' as const }),
        };
      }),
  };
});
