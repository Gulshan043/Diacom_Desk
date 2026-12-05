'use client';

import {
  Axis3d,
  Contrast,
  Crosshair,
  Eraser,
  FileExclamationPoint,
  FileText,
  Hand,
  Info,
  Layers,
  Play,
  LayoutList,
  LocateFixed,
  MessageSquareText,
  PanelLeft,
  RotateCcw,
  Ruler,
  Search,
  SunMedium,
  Upload,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Logo } from '@/components/app/Logo';
import { SERIES_PANEL_WIDTH } from '@/components/series/SeriesPanel';
import { cn } from '@/lib/cn';
import { isToolAvailable, type PrimaryTool } from '@/lib/cornerstone/toolPlan';
import { SHORTCUT_LABELS } from '@/lib/shortcuts';
import { toggleMpr } from '@/services/mprService';
import { resetView, toggleCineBar, toggleInvert, toggleTool } from '@/services/viewerService';
import { selectCanCine, selectMprUnavailableReason, useViewerStore } from '@/store/viewerStore';
import { LayoutPicker } from './LayoutPicker';
import { MeasurementMenu } from './MeasurementMenu';
import { EllipseRoiIcon } from './measurementIcons';
import { RotateMenu } from './RotateMenu';
import { ToolbarButton } from './ToolbarButton';
import { ToolScroller } from './ToolScroller';

interface ToolDefinition {
  tool: PrimaryTool;
  /** Accessible name and tooltip. */
  label: string;
  /** Text under the icon. */
  text: string;
  icon: LucideIcon;
}

const MANIPULATION: ToolDefinition[] = [
  { tool: 'WindowLevel', label: 'Window/Level', text: 'Window Level', icon: SunMedium },
  { tool: 'Pan', label: 'Pan', text: 'Pan', icon: Hand },
  { tool: 'StackScroll', label: 'Stack scroll', text: 'Stack Scroll', icon: Layers },
  { tool: 'Zoom', label: 'Zoom', text: 'Zoom', icon: ZoomIn },
  { tool: 'Magnify', label: 'Magnify (hold to show a lens)', text: 'Magnify', icon: Search },
];

/** Shown only while MPR is open. */
const CROSSHAIRS: ToolDefinition = {
  tool: 'Crosshairs',
  label: 'Crosshairs (move the other planes to a point)',
  text: 'Crosshairs',
  icon: LocateFixed,
};

/** The Measurement menu (Angle, Cobb Angle, Bidirectional, Rectangle, Circle and more) sits in place of this. */
const MEASUREMENT_MENU = 'measurement-menu';

const MEASUREMENT: (ToolDefinition | typeof MEASUREMENT_MENU)[] = [
  { tool: 'Length', label: 'Length measurement', text: 'Length', icon: Ruler },
  MEASUREMENT_MENU,
  { tool: 'EllipticalROI', label: 'Elliptical ROI', text: 'Ellipse', icon: EllipseRoiIcon },
  { tool: 'Probe', label: 'Pointer HU (pixel value)', text: 'Pointer HU', icon: Crosshair },
  { tool: 'ArrowAnnotate', label: 'Annotate (arrow with text)', text: 'Annotate', icon: MessageSquareText },
  { tool: 'Eraser', label: 'Erase measurement', text: 'Erase', icon: Eraser },
];

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex h-full items-center gap-0.5 max-sm:contents">
      {children}
    </div>
  );
}

const Divider = () => <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-line max-sm:hidden" />;

/** Opens and closes the report editor beside the image. */
function ReportButton() {
  const isOpen = useViewerStore((s) => s.isReportPanelOpen);
  const toggleReportPanel = useViewerStore((s) => s.toggleReportPanel);

  return (
    <ToolbarButton
      icon={FileText}
      label={isOpen ? 'Hide report' : 'Write report'}
      text="Report"
      pressed={isOpen}
      onClick={toggleReportPanel}
    />
  );
}

/**
 * The import report, while some files could not be loaded (it is always on
 * the study list's header). The Report button, at the toolbar's right end, is the study's report.
 */
function ImportIssuesButton() {
  const issueCount = useViewerStore((s) => s.issues.length);
  const hasErrors = useViewerStore((s) => s.issues.some((issue) => issue.severity === 'error'));
  const setOpen = useViewerStore((s) => s.setImportReportOpen);

  if (issueCount === 0) return null;
  return (
    <ToolbarButton
      icon={FileExclamationPoint}
      label={`Import report (${issueCount} files not loaded)`}
      text="Issues"
      onClick={() => setOpen(true)}
      badge={
        <span
          aria-hidden
          className={cn(
            'pointer-events-none absolute top-1 right-1.5 min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-semibold text-black tabular-nums',
            hasErrors ? 'bg-danger' : 'bg-warn',
          )}
        >
          {issueCount > 99 ? '99+' : issueCount}
        </span>
      }
    />
  );
}

/**
 * The viewer's toolbar across the top of the image: study navigation, the
 * left-button tool, view actions, loading files and the side panels. Every
 * button acts on the viewer; nothing here is decorative.
 */
export function ViewerToolbar() {
  const activeTool = useViewerStore((s) => s.activeTool);
  const isMprOpen = useViewerStore((s) => s.mpr !== null);
  const mprUnavailable = useViewerStore((s) => (s.mpr ? null : selectMprUnavailableReason(s, s.selectedSeriesUID)));
  // Invert and Reset act on the MPR planes while MPR is open, else on the active pane.
  const isReady = useViewerStore((s) => (s.mpr ? s.mpr.load.status === 'ready' : s.viewport.status === 'ready'));
  const inverted = useViewerStore((s) =>
    s.mpr ? (s.mpr.planes[0]?.view.inverted ?? false) : s.viewport.status === 'ready' && s.viewport.view.inverted,
  );
  const isCineOpen = useViewerStore((s) => s.isCineOpen);
  const canCine = useViewerStore(selectCanCine);
  const isImporting = useViewerStore((s) => s.intake.status === 'running');
  const showStudyList = useViewerStore((s) => s.showStudyList);
  const isSeriesPanelOpen = useViewerStore((s) => s.isSeriesPanelOpen);
  const toggleSeriesPanel = useViewerStore((s) => s.toggleSeriesPanel);
  const isMetadataPanelOpen = useViewerStore((s) => s.isMetadataPanelOpen);
  const toggleMetadataPanel = useViewerStore((s) => s.toggleMetadataPanel);
  const setUploadDialogOpen = useViewerStore((s) => s.setUploadDialogOpen);

  return (
    <div
      role="toolbar"
      aria-label="Image tools"
      className={cn(
        '@container flex h-12 shrink-0 items-center border-b border-line bg-panel px-1.5 py-1',
        'max-sm:order-last max-sm:grid max-sm:overflow-x-auto max-sm:h-auto max-sm:auto-cols-[4.25rem] max-sm:auto-rows-[2.75rem] max-sm:grid-flow-col max-sm:grid-rows-2 max-sm:justify-start max-sm:gap-0.5 max-sm:border-t max-sm:border-b-0 max-sm:pb-[max(0.25rem,env(safe-area-inset-bottom))] max-sm:[container-type:normal]',
      )}
    >
      {/*
       * The app's name, above the series panel and exactly its width,
       * so every tool starts where the image does. Edge to edge (cancelling
       * the toolbar's padding) so its border meets the panel's. Not on phones,
       * where the toolbar is at the bottom. A click goes back to the study
       * list, like the Studies button.
       */}
      <div
        className={cn(
          '-my-1 -ml-1.5 mr-1 flex shrink-0 items-center justify-center self-stretch border-r border-line max-sm:hidden',
          SERIES_PANEL_WIDTH,
        )}
      >
        <button
          type="button"
          title="Back to the study list"
          aria-label="DICOM Desk home (study list)"
          onClick={showStudyList}
          className="rounded-md px-2 py-1.5 transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-accent"
        >
          <Logo />
        </button>
      </div>
      {/* The tools slide sideways when the toolbar is too narrow for them (a side panel open); the name stays. */}
      <ToolScroller>
        <Group label="Navigation">
          <ToolbarButton
            icon={PanelLeft}
            label={isSeriesPanelOpen ? 'Hide series panel' : 'Show series panel'}
            text="Series"
            pressed={isSeriesPanelOpen}
            onClick={toggleSeriesPanel}
          />
        </Group>
        <Divider />
        {[
          { label: 'Manipulation tools', tools: isMprOpen ? [...MANIPULATION, CROSSHAIRS] : MANIPULATION },
          { label: 'Measurement tools', tools: MEASUREMENT },
        ].map((group) => (
          <div key={group.label} className="flex h-full items-center max-sm:contents">
            <Group label={group.label}>
              {group.tools.map((item) => {
                if (item === MEASUREMENT_MENU) return <MeasurementMenu key={item} />;
                const { tool, label, text, icon } = item;
                // Measuring and the Magnify lens on reformatted planes are not supported yet.
                const unavailable = isMprOpen && !isToolAvailable(tool, 'mpr');
                return (
                  <ToolbarButton
                    key={tool}
                    icon={icon}
                    label={label}
                    text={text}
                    shortcut={SHORTCUT_LABELS[tool]}
                    pressed={activeTool === tool}
                    disabled={unavailable}
                    hint={unavailable ? 'Not available in MPR' : undefined}
                    onClick={() => toggleTool(tool)}
                  />
                );
              })}
            </Group>
            <Divider />
          </div>
        ))}
        <Group label="Layout">
          <LayoutPicker />
          <ToolbarButton
            icon={Axis3d}
            label="MPR"
            text="MPR"
            shortcut={SHORTCUT_LABELS.mpr}
            pressed={isMprOpen}
            disabled={mprUnavailable !== null}
            hint={mprUnavailable ?? undefined}
            onClick={toggleMpr}
          />
        </Group>
        <Divider />
        <Group label="Cine">
          <ToolbarButton
            icon={Play}
            label="Cine mode"
            text="Cine"
            shortcut={SHORTCUT_LABELS.cine}
            pressed={isCineOpen}
            disabled={!canCine && !isCineOpen}
            hint={isMprOpen ? 'Not available in MPR' : 'Cine needs a series with at least 2 images'}
            onClick={toggleCineBar}
          />
        </Group>
        <Divider />
        <Group label="View actions">
          {/* Rotation and flips on reformatted planes are not supported yet. */}
          <RotateMenu disabled={!isReady || isMprOpen} hint={isMprOpen ? 'Not available in MPR' : undefined} />
          <ToolbarButton
            icon={Contrast}
            label="Invert"
            text="Invert"
            shortcut={SHORTCUT_LABELS.invert}
            pressed={inverted}
            disabled={!isReady}
            onClick={() => toggleInvert()}
          />
          <ToolbarButton
            icon={RotateCcw}
            label="Reset view"
            text="Reset View"
            shortcut={SHORTCUT_LABELS.reset}
            disabled={!isReady}
            onClick={() => resetView()}
          />
        </Group>

        <div className="ml-auto flex h-full items-center pl-2 max-sm:contents">
          <Divider />
          <Group label="Studies and files">
            <ToolbarButton icon={LayoutList} label="Back to the study list" text="Studies" onClick={showStudyList} />
            <ToolbarButton
              icon={Upload}
              label="Upload"
              text="Upload"
              tone="primary"
              disabled={isImporting}
              onClick={() => setUploadDialogOpen(true)}
            />
            <ImportIssuesButton />
            <ToolbarButton
              icon={Info}
              label={isMetadataPanelOpen ? 'Hide metadata panel' : 'Show metadata panel'}
              text="Metadata"
              pressed={isMetadataPanelOpen}
              onClick={toggleMetadataPanel}
            />
          </Group>
          <Divider />
          {/* The report last, at the right end, beside the panel it opens. */}
          <ReportButton />
        </div>
      </ToolScroller>
    </div>
  );
}
