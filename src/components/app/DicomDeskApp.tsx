'use client';

import { useEffect, type CSSProperties } from 'react';
import { AuthDialog } from '@/components/auth/AuthDialog';
import { SignInPromptDialog } from '@/components/auth/SignInPromptDialog';
import { DropOverlay } from '@/components/intake/DropOverlay';
import { ImportReportDialog } from '@/components/intake/ImportReportDialog';
import { IntakeProgressView } from '@/components/intake/IntakeProgressView';
import { UploadDialog } from '@/components/intake/UploadDialog';
import { AnnotationTextDialog } from '@/components/viewer/AnnotationTextDialog';
import { MetadataPanel } from '@/components/metadata/MetadataPanel';
import { KeyImagesDialog } from '@/components/report/KeyImagesDialog';
import { REPORT_PANEL_WIDTH, REPORT_PANEL_WIDTH_VAR, ReportPanel } from '@/components/report/ReportPanel';
import { SERIES_PANEL_WIDTH, SeriesPanel } from '@/components/series/SeriesPanel';
import { StudyListView } from '@/components/studies/StudyListView';
import { TemplatesView } from '@/components/templates/TemplatesView';
import { CineBar } from '@/components/viewer/CineBar';
import { ViewerArea } from '@/components/viewer/ViewerArea';
import { ViewerToolbar } from '@/components/viewer/ViewerToolbar';
import { useWindowFileDrop } from '@/hooks/useWindowFileDrop';
import { startEngine } from '@/services/engineService';
import { importFiles } from '@/services/intakeService';
import { initAuth } from '@/services/authService';
import { useViewerStore } from '@/store/viewerStore';
import { AppHeader } from './AppHeader';
import { SidePanelSlot } from '@/components/ui/SidePanelSlot';
import { ErrorBanner } from './ErrorBanner';
import { Toast } from './Toast';

/** True while a study is open in the viewer (rather than the study list). */
const selectIsViewing = (s: ReturnType<typeof useViewerStore.getState>) =>
  s.view === 'viewer' && s.panes.some((pane) => pane.seriesUID !== null);

function ImportingOverlay() {
  const isImporting = useViewerStore((s) => s.intake.status === 'running');
  if (!isImporting) return null;
  // An overlay, so the viewer (and its rendering engine) stays mounted while files are read.
  return (
    <div className="absolute inset-0 z-30 flex bg-canvas/75 backdrop-blur-[1px]">
      <IntakeProgressView />
    </div>
  );
}

/**
 * Viewer layout: the toolbar spans the top; below it the series panel (logo,
 * study and series) slides in and out beside the image and the metadata panel.
 * The report slides in on the right at the window's full height, the toolbar
 * narrowing beside it.
 */
function ViewerLayout() {
  const isSeriesPanelOpen = useViewerStore((s) => s.isSeriesPanelOpen);
  const isMetadataPanelOpen = useViewerStore((s) => s.isMetadataPanelOpen);
  const isReportPanelOpen = useViewerStore((s) => s.isReportPanelOpen);
  const reportPanelWidth = useViewerStore((s) => s.reportPanelWidth);
  // Matches PaneViewport, which is mounted only for a pane with a series and not while MPR is open.
  const activePaneShowsToast = useViewerStore(
    (s) => s.engine.status === 'ready' && s.mpr === null && s.panes[s.activePane]?.seriesUID != null,
  );

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col">
        <ViewerToolbar />
        <div className="relative flex min-h-0 flex-1 overflow-hidden">
          <SidePanelSlot
            side="left"
            open={isSeriesPanelOpen}
            width={SERIES_PANEL_WIDTH}
            closedWidth={`${SERIES_PANEL_WIDTH} lg:w-0`}
          >
            <SeriesPanel />
          </SidePanelSlot>
          <div className="relative flex min-w-0 flex-1 overflow-hidden">
            <main className="relative flex min-w-0 flex-1 flex-col">
              <ErrorBanner />
              <div className="relative flex min-h-0 flex-1 flex-col">
                <ViewerArea />
                {/* Normally the active pane shows the toast; here only when it has no image (empty pane, MPR). */}
                {!activePaneShowsToast && <Toast inViewer />}
              </div>
              <CineBar />
              <ImportingOverlay />
            </main>
            <SidePanelSlot
              side="right"
              open={isMetadataPanelOpen}
              width="w-80 max-sm:w-full xl:w-[22rem]"
              closedWidth="w-80 max-sm:w-full lg:w-0"
            >
              <MetadataPanel />
            </SidePanelSlot>
          </div>
        </div>
      </div>
      {/* The report takes the window's full height, beside the toolbar too, so the editor gets the most room. */}
      <SidePanelSlot
        side="right"
        open={isReportPanelOpen}
        width={REPORT_PANEL_WIDTH}
        closedWidth={`${REPORT_PANEL_WIDTH} lg:w-0`}
        style={{ [REPORT_PANEL_WIDTH_VAR]: `${reportPanelWidth}px` } as CSSProperties}
      >
        <ReportPanel />
      </SidePanelSlot>
      <KeyImagesDialog />
    </div>
  );
}

function StudyListLayout() {
  return (
    <>
      <AppHeader />
      <main className="relative flex min-h-0 flex-1 flex-col">
        <ErrorBanner />
        <StudyListView />
        <ImportingOverlay />
      </main>
    </>
  );
}

/** The report templates page, under the study list's header. */
function TemplatesLayout() {
  return (
    <>
      <AppHeader />
      <main className="relative flex min-h-0 flex-1 flex-col">
        <TemplatesView />
      </main>
    </>
  );
}

export function DicomDeskApp() {
  const isViewing = useViewerStore(selectIsViewing);
  const isTemplates = useViewerStore((s) => s.view === 'templates');
  const isImporting = useViewerStore((s) => s.intake.status === 'running');
  const isUploadDialogOpen = useViewerStore((s) => s.isUploadDialogOpen);

  // Files can also be dropped anywhere in the window; the upload dialog takes its own drops.
  // Not on the templates page, where a dropped file would import studies out of sight.
  const isDragging = useWindowFileDrop(
    ({ files, roots, name }) => void importFiles(files, { roots, name }),
    !isImporting && !isUploadDialogOpen && !isTemplates,
  );

  useEffect(() => {
    startEngine();
    // Who is signed in; their saved study list then comes back without reading any image.
    void initAuth();
  }, []);

  useEffect(() => {
    // Start with the series column closed where it would cover the image.
    if (window.matchMedia('(max-width: 1023px)').matches) {
      useViewerStore.getState().setSeriesPanelOpen(false);
    }
  }, []);

  return (
    <div className="flex h-dvh flex-col">
      {isTemplates ? <TemplatesLayout /> : isViewing ? <ViewerLayout /> : <StudyListLayout />}
      <ImportReportDialog />
      <UploadDialog />
      <AnnotationTextDialog />
      {/* While a study is open the toast shows inside the image area instead (ViewerLayout). */}
      {!isViewing && <Toast />}
      <AuthDialog />
      <SignInPromptDialog />
      {isDragging && <DropOverlay />}
    </div>
  );
}
