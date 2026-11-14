'use client';

import { useEffect } from 'react';
import { DropOverlay } from '@/components/intake/DropOverlay';
import { EmptyState } from '@/components/intake/EmptyState';
import { ImportReportDialog } from '@/components/intake/ImportReportDialog';
import { IntakeProgressView } from '@/components/intake/IntakeProgressView';
import { IntakeReport } from '@/components/intake/IntakeReport';
import { MetadataPanel } from '@/components/metadata/MetadataPanel';
import { SeriesPanel } from '@/components/series/SeriesPanel';
import { ViewerArea } from '@/components/viewer/ViewerArea';
import { useWindowFileDrop } from '@/hooks/useWindowFileDrop';
import { startEngine } from '@/services/engineService';
import { importFiles } from '@/services/intakeService';
import { useViewerStore } from '@/store/viewerStore';
import { AppHeader } from './AppHeader';
import { ErrorBanner } from './ErrorBanner';

function MainContent() {
  const hasSeries = useViewerStore((s) => s.selectedSeriesUID !== null);
  const hasData = useViewerStore((s) => s.instanceOrder.length > 0 || s.issues.length > 0);
  const isImporting = useViewerStore((s) => s.intake.status === 'running');

  if (hasSeries) {
    return (
      <>
        <ViewerArea />
        {isImporting && (
          // Keep the viewer mounted (and its rendering engine alive) while more files are read.
          <div className="absolute inset-0 z-30 flex bg-canvas/75 backdrop-blur-[1px]">
            <IntakeProgressView />
          </div>
        )}
      </>
    );
  }
  if (isImporting) return <IntakeProgressView />;
  // Files were read but none can be displayed: show why.
  if (hasData) return <IntakeReport />;
  return <EmptyState />;
}

export function DicomDeskApp() {
  const hasData = useViewerStore((s) => s.instanceOrder.length > 0 || s.issues.length > 0);
  const hasStudies = useViewerStore((s) => s.studies.length > 0);
  const isImporting = useViewerStore((s) => s.intake.status === 'running');
  const isSeriesPanelOpen = useViewerStore((s) => s.isSeriesPanelOpen);
  const isMetadataPanelOpen = useViewerStore((s) => s.isMetadataPanelOpen);

  const isDragging = useWindowFileDrop((files) => void importFiles(files), !isImporting);

  useEffect(() => {
    startEngine();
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
        {hasStudies && isSeriesPanelOpen && <SeriesPanel />}
        <main className="relative flex min-w-0 flex-1 flex-col">
          <ErrorBanner />
          <MainContent />
        </main>
        {hasData && isMetadataPanelOpen && <MetadataPanel />}
      </div>
      <ImportReportDialog />
      {isDragging && <DropOverlay />}
    </div>
  );
}
