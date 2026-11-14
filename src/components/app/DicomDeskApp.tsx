'use client';

import { useEffect } from 'react';
import { DropOverlay } from '@/components/intake/DropOverlay';
import { ImportReportDialog } from '@/components/intake/ImportReportDialog';
import { IntakeProgressView } from '@/components/intake/IntakeProgressView';
import { MetadataPanel } from '@/components/metadata/MetadataPanel';
import { SeriesPanel } from '@/components/series/SeriesPanel';
import { StudyListView } from '@/components/studies/StudyListView';
import { ViewerArea } from '@/components/viewer/ViewerArea';
import { useWindowFileDrop } from '@/hooks/useWindowFileDrop';
import { startEngine } from '@/services/engineService';
import { importFiles } from '@/services/intakeService';
import { loadSampleCatalog } from '@/services/sampleService';
import { useViewerStore } from '@/store/viewerStore';
import { AppHeader } from './AppHeader';
import { ErrorBanner } from './ErrorBanner';

/** True while a study is open in the viewer (rather than the study list). */
const selectIsViewing = (s: ReturnType<typeof useViewerStore.getState>) =>
  s.view === 'viewer' && s.selectedSeriesUID !== null;

function MainContent() {
  const isViewing = useViewerStore(selectIsViewing);
  const isImporting = useViewerStore((s) => s.intake.status === 'running');

  return (
    <>
      {isViewing ? <ViewerArea /> : <StudyListView />}
      {isImporting && (
        // An overlay, so the viewer (and its rendering engine) stays mounted while files are read.
        <div className="absolute inset-0 z-30 flex bg-canvas/75 backdrop-blur-[1px]">
          <IntakeProgressView />
        </div>
      )}
    </>
  );
}

export function DicomDeskApp() {
  const isViewing = useViewerStore(selectIsViewing);
  const isImporting = useViewerStore((s) => s.intake.status === 'running');
  const isSeriesPanelOpen = useViewerStore((s) => s.isSeriesPanelOpen);
  const isMetadataPanelOpen = useViewerStore((s) => s.isMetadataPanelOpen);

  const isDragging = useWindowFileDrop((files) => void importFiles(files), !isImporting);

  useEffect(() => {
    startEngine();
    void loadSampleCatalog();
  }, []);

  useEffect(() => {
    // Start with the side panels closed where they would cover the image.
    if (window.matchMedia('(max-width: 1023px)').matches) {
      const { setSeriesPanelOpen, setMetadataPanelOpen } = useViewerStore.getState();
      setSeriesPanelOpen(false);
      setMetadataPanelOpen(false);
    }
  }, []);

  return (
    <div className="flex h-dvh flex-col">
      <AppHeader />
      <div className="relative flex min-h-0 flex-1">
        {isViewing && isSeriesPanelOpen && <SeriesPanel />}
        <main className="relative flex min-w-0 flex-1 flex-col">
          <ErrorBanner />
          <MainContent />
        </main>
        {isViewing && isMetadataPanelOpen && <MetadataPanel />}
      </div>
      <ImportReportDialog />
      {isDragging && <DropOverlay />}
    </div>
  );
}
