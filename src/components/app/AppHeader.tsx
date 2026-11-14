'use client';

import {
  FileText,
  FolderOpen,
  LayoutList,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Upload,
  X,
} from 'lucide-react';
import { Button, IconButton } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { formatDicomDate, formatPersonName } from '@/lib/dicom/format';
import { chooseAndImport, clearDataset } from '@/services/intakeService';
import { useViewerStore } from '@/store/viewerStore';
import type { DicomInstanceMetadata } from '@/types/dicom';
import { EngineStatusBadge } from './EngineStatusBadge';
import { Logo } from './Logo';

function StudyContext({ metadata }: { metadata: DicomInstanceMetadata }) {
  const parts = [
    formatPersonName(metadata.patientName),
    metadata.studyDescription,
    formatDicomDate(metadata.studyDate),
  ].filter(Boolean);
  if (parts.length === 0) return null;

  const [patient, ...rest] = parts;
  return (
    <div className="flex min-w-0 items-center gap-2 text-[13px] max-md:hidden" aria-label="Selected study">
      <span className="h-5 w-px shrink-0 bg-line" aria-hidden />
      <span className="truncate font-medium text-fg">{patient}</span>
      {rest.map((part) => (
        <span key={part} className="flex min-w-0 items-center gap-2 text-fg-muted">
          <span aria-hidden className="text-fg-faint">
            ·
          </span>
          <span className="truncate">{part}</span>
        </span>
      ))}
    </div>
  );
}

function ImportReportButton() {
  const issueCount = useViewerStore((s) => s.issues.length);
  const hasErrors = useViewerStore((s) => s.issues.some((issue) => issue.severity === 'error'));
  const setOpen = useViewerStore((s) => s.setImportReportOpen);
  const label = issueCount > 0 ? `Import report (${issueCount} files not loaded)` : 'Import report';

  return (
    <span className="relative">
      <IconButton icon={FileText} label={label} onClick={() => setOpen(true)} />
      {issueCount > 0 && (
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute -top-0.5 -right-0.5 min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-semibold tabular-nums',
            hasErrors ? 'bg-danger text-black' : 'bg-warn text-black',
          )}
        >
          {issueCount > 99 ? '99+' : issueCount}
        </span>
      )}
    </span>
  );
}

export function AppHeader() {
  const selected = useViewerStore((s) => (s.selectedInstanceId ? s.instances[s.selectedInstanceId] : undefined));
  const hasData = useViewerStore((s) => s.instanceOrder.length > 0 || s.issues.length > 0);
  const isViewing = useViewerStore((s) => s.view === 'viewer' && s.selectedSeriesUID !== null);
  const isImporting = useViewerStore((s) => s.intake.status === 'running');
  const showStudyList = useViewerStore((s) => s.showStudyList);
  const isSeriesPanelOpen = useViewerStore((s) => s.isSeriesPanelOpen);
  const toggleSeriesPanel = useViewerStore((s) => s.toggleSeriesPanel);
  const isMetadataPanelOpen = useViewerStore((s) => s.isMetadataPanelOpen);
  const toggleMetadataPanel = useViewerStore((s) => s.toggleMetadataPanel);

  return (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line bg-panel px-3">
      {isViewing && (
        <IconButton
          icon={isSeriesPanelOpen ? PanelLeftClose : PanelLeftOpen}
          label={isSeriesPanelOpen ? 'Hide series panel' : 'Show series panel'}
          active={isSeriesPanelOpen}
          aria-pressed={isSeriesPanelOpen}
          onClick={toggleSeriesPanel}
          className="-mr-1"
        />
      )}
      <Logo />
      {isViewing && (
        <>
          <Button variant="ghost" size="sm" icon={LayoutList} onClick={showStudyList} aria-label="Back to the study list">
            <span className="max-md:hidden">Study list</span>
          </Button>
          {selected && <StudyContext metadata={selected.metadata} />}
        </>
      )}

      <div className="ml-auto flex items-center gap-1.5">
        <EngineStatusBadge />
        {/* On the study list, the upload options sit below the list itself. */}
        {isViewing && (
          <>
            <span className="mx-1 h-5 w-px bg-line" aria-hidden />
            <IconButton
              icon={FolderOpen}
              label="Open a folder of DICOM files"
              disabled={isImporting}
              onClick={() => void chooseAndImport({ directory: true })}
            />
            <Button
              variant="primary"
              icon={Upload}
              disabled={isImporting}
              onClick={() => void chooseAndImport()}
              aria-label="Upload DICOM files"
            >
              <span className="max-sm:hidden">Upload DICOM</span>
            </Button>
          </>
        )}
        {hasData && (
          <>
            <ImportReportButton />
            <IconButton icon={X} label="Close all images" disabled={isImporting} onClick={clearDataset} />
          </>
        )}
        {isViewing && (
          <IconButton
            icon={isMetadataPanelOpen ? PanelRightClose : PanelRightOpen}
            label={isMetadataPanelOpen ? 'Hide metadata panel' : 'Show metadata panel'}
            active={isMetadataPanelOpen}
            aria-pressed={isMetadataPanelOpen}
            onClick={toggleMetadataPanel}
          />
        )}
      </div>
    </header>
  );
}
