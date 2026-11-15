import { create } from 'zustand';
import type { Measurement } from '@/lib/cornerstone/measurements';
import type { ViewState } from '@/lib/cornerstone/stackViewport';
import { DEFAULT_PRIMARY_TOOL, type PrimaryTool } from '@/lib/cornerstone/toolPlan';
import { groupInstances } from '@/lib/dicom/groupInstances';
import { SINGLE_LAYOUT, assignSeriesToPanes, clampLayout, paneCount, type GridLayout } from '@/lib/layout';
import type { DicomInstance, DicomSeries, DicomStudy } from '@/types/dicom';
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

/** What a viewport is doing. Pixel data itself lives in Cornerstone. */
export type ViewportState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; view: ViewState; notice: string | null }
  | { status: 'error'; message: string };

/** The study list (home) or the viewer for the open study. */
export type AppView = 'studies' | 'viewer';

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

  /** Tool on the left mouse button, as last reported by Cornerstone. */
  activeTool: PrimaryTool;
  /** Every measurement in the session, mirrored from Cornerstone's annotation state. */
  measurements: ImageMeasurement[];

  view: AppView;

  isSeriesPanelOpen: boolean;
  isMetadataPanelOpen: boolean;
  isImportReportOpen: boolean;
  /** The upload dialog: drop or choose files, folders and ZIP archives. */
  isUploadDialogOpen: boolean;
  engine: EngineState;
  error: AppError | null;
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
  setViewportError: (message: string, pane?: number) => void;
  setActivePane: (pane: number) => void;
  /** Changes the number of panes. Remaining panes keep their series; new ones take unseen series of the study. */
  setLayout: (layout: GridLayout) => void;
  setActiveTool: (tool: PrimaryTool) => void;
  setMeasurements: (measurements: ImageMeasurement[]) => void;
  setSeriesPanelOpen: (open: boolean) => void;
  toggleSeriesPanel: () => void;
  setMetadataPanelOpen: (open: boolean) => void;
  toggleMetadataPanel: () => void;
  setImportReportOpen: (open: boolean) => void;
  setUploadDialogOpen: (open: boolean) => void;
  setEngineState: (engine: EngineState) => void;
  setError: (error: AppError | null) => void;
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

export const selectPaneSeries = (s: ViewerState, pane: number) => findSeries(s.studies, s.panes[pane]?.seriesUID ?? null);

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
    layout: SINGLE_LAYOUT,
    ...project(emptyPanes(SINGLE_LAYOUT), 0),
    intake: idleIntake,
    isSeriesPanelOpen: true,
    // Closed by default so the image gets the width; the toolbar opens it.
    isMetadataPanelOpen: false,
    activeTool: DEFAULT_PRIMARY_TOOL,
    engine: { status: 'idle' },
    error: null,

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
          return { view: 'viewer', ...project(state.panes, activeShowsStudy ? state.activePane : shown) };
        }
        // Spread the study's series over the panes, in order.
        const panes = state.panes.map((_, i) => paneFor(study.series[i] ?? null));
        return { view: 'viewer', ...project(panes, 0) };
      }),

    showStudyList: () => set({ view: 'studies', isImportReportOpen: false }),

    abortIntake: () => set({ intake: idleIntake }),

    selectSeries: (seriesInstanceUID, pane) =>
      set((state) => {
        const index = pane ?? state.activePane;
        const current = state.panes[index];
        const series = findSeries(state.studies, seriesInstanceUID);
        if (!current || !series) return {};
        if (current.seriesUID === seriesInstanceUID) {
          return index === state.activePane ? {} : project(state.panes, index);
        }
        return project(replacePane(state.panes, index, paneFor(series)), index);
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
        return { view: 'viewer', ...project(replacePane(state.panes, index, next), index) };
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

    setViewportError: (message, pane) =>
      setPane(pane, (current) => ({ ...current, viewport: { status: 'error', message } })),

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
        return { layout, ...project(panes, state.activePane < count ? state.activePane : 0) };
      }),

    setActiveTool: (tool) => set({ activeTool: tool }),

    setMeasurements: (measurements) => set({ measurements }),

    setSeriesPanelOpen: (open) => set({ isSeriesPanelOpen: open }),

    toggleSeriesPanel: () => set((state) => ({ isSeriesPanelOpen: !state.isSeriesPanelOpen })),

    setMetadataPanelOpen: (open) => set({ isMetadataPanelOpen: open }),

    toggleMetadataPanel: () => set((state) => ({ isMetadataPanelOpen: !state.isMetadataPanelOpen })),

    setImportReportOpen: (open) => set({ isImportReportOpen: open }),
    setUploadDialogOpen: (open) => set({ isUploadDialogOpen: open }),

    setEngineState: (engine) => set({ engine }),

    setError: (error) => set({ error }),

    resetDataset: () =>
      set((state) => ({ ...emptyDataset, ...project(emptyPanes(state.layout), 0), intake: idleIntake, error: null })),

    removeStudy: (studyInstanceUID) =>
      set((state) => {
        const study = state.studies.find((s) => s.studyInstanceUID === studyInstanceUID);
        if (!study) return {};
        const removed = new Set(study.series.flatMap((s) => s.instanceIds));
        const removedSeries = new Set(study.series.map((s) => s.seriesInstanceUID));
        const instances = { ...state.instances };
        for (const id of removed) delete instances[id];
        const panes = state.panes.map((p) => (p.seriesUID && removedSeries.has(p.seriesUID) ? EMPTY_PANE : p));
        return {
          instances,
          instanceOrder: state.instanceOrder.filter((id) => !removed.has(id)),
          studies: state.studies.filter((s) => s !== study),
          measurements: state.measurements.filter((m) => !m.instanceId || !removed.has(m.instanceId)),
          ...project(panes, state.activePane),
          // With nothing left on screen, the viewer has nothing to show.
          ...(panes.every((p) => p.seriesUID === null) && { view: 'studies' as const }),
        };
      }),
  };
});
