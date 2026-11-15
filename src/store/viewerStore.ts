import { create } from 'zustand';
import type { Measurement } from '@/lib/cornerstone/measurements';
import type { ViewState } from '@/lib/cornerstone/stackViewport';
import { DEFAULT_PRIMARY_TOOL, type PrimaryTool } from '@/lib/cornerstone/toolPlan';
import { groupInstances } from '@/lib/dicom/groupInstances';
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

/** What the main viewport is doing. Pixel data itself lives in Cornerstone. */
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

  selectedSeriesUID: string | null;
  /** Index into the selected series' instanceIds that should be displayed. */
  currentImageIndex: number;
  /** The instance shown in the viewport (drives the metadata panel). */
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

interface ViewerActions {
  beginIntake: (total: number) => void;
  setIntakeProgress: (processed: number, total: number, phase?: IntakePhase) => void;
  /** Merges a finished intake batch into the dataset and regroups it. */
  completeIntake: (result: IntakeBatchResult) => void;
  abortIntake: () => void;
  /** Opens a loaded study in the viewer (its first series, unless one of its series is already shown). */
  openStudy: (studyInstanceUID: string) => void;
  showStudyList: () => void;
  selectSeries: (seriesInstanceUID: string) => void;
  /** Shows a specific instance: selects its series and moves to it. */
  showInstance: (instanceId: string) => void;
  /** Requests another image of the selected series. */
  setCurrentImageIndex: (index: number) => void;
  setViewportLoading: () => void;
  /** Called by the viewport once an image is on screen. */
  setViewportDisplayed: (index: number, view: ViewState, notice: string | null) => void;
  /** Called when Cornerstone itself changed the image (e.g. wheel scrolling). */
  syncDisplayedImage: (index: number, view: ViewState) => void;
  /** Called when window/level, zoom, pan or inversion changed. */
  updateView: (view: ViewState) => void;
  setActiveTool: (tool: PrimaryTool) => void;
  setMeasurements: (measurements: ImageMeasurement[]) => void;
  setViewportError: (message: string) => void;
  setSeriesPanelOpen: (open: boolean) => void;
  toggleSeriesPanel: () => void;
  setMetadataPanelOpen: (open: boolean) => void;
  toggleMetadataPanel: () => void;
  setImportReportOpen: (open: boolean) => void;
  setUploadDialogOpen: (open: boolean) => void;
  setEngineState: (engine: EngineState) => void;
  setError: (error: AppError | null) => void;
  /** Removes every loaded instance and issue and returns to the study list. */
  resetDataset: () => void;
  /** Removes one study's instances (and their measurements) from the session. */
  removeStudy: (studyInstanceUID: string) => void;
}

export type ViewerStore = ViewerState & ViewerActions;

const emptyDataset = {
  instances: {},
  instanceOrder: [],
  studies: [],
  issues: [],
  ignoredFileCount: 0,
  selectedSeriesUID: null,
  currentImageIndex: 0,
  selectedInstanceId: null,
  viewport: { status: 'idle' },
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

export const selectSelectedSeries = (s: ViewerState) => findSeries(s.studies, s.selectedSeriesUID);

export const useViewerStore = create<ViewerStore>()((set) => ({
  ...emptyDataset,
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
      const base = {
        instances,
        instanceOrder: [...state.instanceOrder, ...added],
        studies,
        issues: [...state.issues, ...result.issues],
        ignoredFileCount: state.ignoredFileCount + result.ignoredCount,
        intake: idleIntake,
      };

      // Imports land on the study list; an open series keeps its image.
      const current = findSeries(studies, state.selectedSeriesUID);
      if (!current) return base;
      const index = state.selectedInstanceId ? current.instanceIds.indexOf(state.selectedInstanceId) : -1;
      return { ...base, currentImageIndex: Math.max(0, index) };
    }),

  openStudy: (studyInstanceUID) =>
    set((state) => {
      const study = state.studies.find((s) => s.studyInstanceUID === studyInstanceUID);
      if (!study) return {};
      const showing = study.series.some((s) => s.seriesInstanceUID === state.selectedSeriesUID);
      if (showing) return { view: 'viewer' };
      const first = study.series[0];
      return {
        view: 'viewer',
        selectedSeriesUID: first?.seriesInstanceUID ?? null,
        currentImageIndex: 0,
        selectedInstanceId: first?.instanceIds[0] ?? null,
        viewport: first ? { status: 'loading' } : { status: 'idle' },
      };
    }),

  showStudyList: () => set({ view: 'studies', isImportReportOpen: false }),

  abortIntake: () => set({ intake: idleIntake }),

  selectSeries: (seriesInstanceUID) =>
    set((state) => {
      if (state.selectedSeriesUID === seriesInstanceUID) return {};
      const series = findSeries(state.studies, seriesInstanceUID);
      if (!series) return {};
      return {
        selectedSeriesUID: seriesInstanceUID,
        currentImageIndex: 0,
        selectedInstanceId: series.instanceIds[0] ?? null,
        viewport: { status: 'loading' },
      };
    }),

  showInstance: (instanceId) =>
    set((state) => {
      const instance = state.instances[instanceId];
      if (!instance) return {};
      const series = findSeries(state.studies, instance.metadata.seriesInstanceUID);
      if (!series) return {};
      return {
        view: 'viewer',
        selectedSeriesUID: series.seriesInstanceUID,
        currentImageIndex: Math.max(0, series.instanceIds.indexOf(instanceId)),
        selectedInstanceId: instanceId,
      };
    }),

  setCurrentImageIndex: (index) =>
    set((state) => {
      const series = findSeries(state.studies, state.selectedSeriesUID);
      if (!series || index < 0 || index >= series.instanceIds.length) return {};
      return { currentImageIndex: index };
    }),

  setViewportLoading: () => set({ viewport: { status: 'loading' } }),

  setViewportDisplayed: (index, view, notice) =>
    set((state) => {
      const series = findSeries(state.studies, state.selectedSeriesUID);
      return {
        currentImageIndex: index,
        selectedInstanceId: series?.instanceIds[index] ?? state.selectedInstanceId,
        viewport: { status: 'ready', view, notice },
      };
    }),

  syncDisplayedImage: (index, view) =>
    set((state) => {
      const series = findSeries(state.studies, state.selectedSeriesUID);
      const instanceId = series?.instanceIds[index];
      if (!instanceId) return {};
      return {
        currentImageIndex: index,
        selectedInstanceId: instanceId,
        viewport: { status: 'ready', view, notice: null },
      };
    }),

  updateView: (view) =>
    set((state) => (state.viewport.status === 'ready' ? { viewport: { ...state.viewport, view } } : {})),

  setActiveTool: (tool) => set({ activeTool: tool }),

  setMeasurements: (measurements) => set({ measurements }),

  setViewportError: (message) => set({ viewport: { status: 'error', message } }),

  setSeriesPanelOpen: (open) => set({ isSeriesPanelOpen: open }),

  toggleSeriesPanel: () => set((state) => ({ isSeriesPanelOpen: !state.isSeriesPanelOpen })),

  setMetadataPanelOpen: (open) => set({ isMetadataPanelOpen: open }),

  toggleMetadataPanel: () => set((state) => ({ isMetadataPanelOpen: !state.isMetadataPanelOpen })),

  setImportReportOpen: (open) => set({ isImportReportOpen: open }),
  setUploadDialogOpen: (open) => set({ isUploadDialogOpen: open }),

  setEngineState: (engine) => set({ engine }),

  setError: (error) => set({ error }),

  resetDataset: () => set({ ...emptyDataset, intake: idleIntake, error: null }),

  removeStudy: (studyInstanceUID) =>
    set((state) => {
      const study = state.studies.find((s) => s.studyInstanceUID === studyInstanceUID);
      if (!study) return {};
      const removed = new Set(study.series.flatMap((s) => s.instanceIds));
      const instances = { ...state.instances };
      for (const id of removed) delete instances[id];
      const base = {
        instances,
        instanceOrder: state.instanceOrder.filter((id) => !removed.has(id)),
        studies: state.studies.filter((s) => s !== study),
        measurements: state.measurements.filter((m) => !m.instanceId || !removed.has(m.instanceId)),
      };
      const wasOpen = study.series.some((s) => s.seriesInstanceUID === state.selectedSeriesUID);
      if (!wasOpen) return base;
      return {
        ...base,
        view: 'studies',
        selectedSeriesUID: null,
        currentImageIndex: 0,
        selectedInstanceId: null,
        viewport: { status: 'idle' },
      };
    }),
}));
