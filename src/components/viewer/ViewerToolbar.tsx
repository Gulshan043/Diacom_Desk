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
import { Fragment, type ReactNode } from 'react';
import { Logo } from '@/components/app/Logo';
import { SERIES_PANEL_WIDTH } from '@/components/series/SeriesPanel';
import { PHONE_QUERY, useMediaQuery } from '@/hooks/useMediaQuery';
import { cn } from '@/lib/cn';
import { isToolAvailable, type PrimaryTool } from '@/lib/cornerstone/toolPlan';
import { SHORTCUT_LABELS } from '@/lib/shortcuts';
import { toggleMpr } from '@/services/mprService';
import { resetView, toggleCineBar, toggleInvert, toggleTool } from '@/services/viewerService';
import {
  selectCanCine,
  selectHasReportDraft,
  selectMprUnavailableReason,
  selectOpenStudy,
  useViewerStore,
} from '@/store/viewerStore';
import { LayoutPicker } from './LayoutPicker';
import { MeasurementMenu } from './MeasurementMenu';
import { EllipseRoiIcon } from './measurementIcons';
import { RotateMenu } from './RotateMenu';
import { ToolbarButton } from './ToolbarButton';
import { ToolScroller } from './ToolScroller';

interface ToolDefinition {
  /** Accessible name and tooltip. */
  label: string;
  /** Text under the icon. */
  text: string;
  icon: LucideIcon;
}

/** The toolbar's tools with a button of their own; the rest of the measurement tools are in the Measurement menu. */
const TOOLS = {
  WindowLevel: { label: 'Window/Level', text: 'Window Level', icon: SunMedium },
  Pan: { label: 'Pan', text: 'Pan', icon: Hand },
  StackScroll: { label: 'Stack scroll', text: 'Stack Scroll', icon: Layers },
  Zoom: { label: 'Zoom', text: 'Zoom', icon: ZoomIn },
  Magnify: { label: 'Magnify (hold to show a lens)', text: 'Magnify', icon: Search },
  // Shown only while MPR is open.
  Crosshairs: { label: 'Crosshairs (move the other planes to a point)', text: 'Crosshairs', icon: LocateFixed },
  Length: { label: 'Length measurement', text: 'Length', icon: Ruler },
  EllipticalROI: { label: 'Elliptical ROI', text: 'Ellipse', icon: EllipseRoiIcon },
  Probe: { label: 'Pointer HU (pixel value)', text: 'Pointer HU', icon: Crosshair },
  ArrowAnnotate: { label: 'Annotate (arrow with text)', text: 'Annotate', icon: MessageSquareText },
  Eraser: { label: 'Erase measurement', text: 'Erase', icon: Eraser },
} satisfies Partial<Record<PrimaryTool, ToolDefinition>>;

type ToolId = keyof typeof TOOLS;

/** Every button of the toolbar: a tool, or one of these. */
type ButtonId =
  | ToolId
  | 'series'
  /** The Measurement menu: Angle, Cobb Angle, Bidirectional, Rectangle, Circle and more. */
  | 'measurements'
  | 'layout'
  | 'mpr'
  | 'cine'
  | 'rotate'
  | 'invert'
  | 'reset'
  | 'studies'
  | 'upload'
  | 'issues'
  | 'metadata'
  | 'report';

const MANIPULATION: ButtonId[] = ['WindowLevel', 'Pan', 'StackScroll', 'Zoom', 'Magnify', 'Crosshairs'];
const MEASUREMENT: ButtonId[] = ['Length', 'measurements', 'EllipticalROI', 'Probe', 'ArrowAnnotate', 'Eraser'];

/**
 * Phones: back to the studies and the tools used most, always in view in the
 * top row. On a touch screen two fingers zoom and three pan whatever is
 * selected, but most people reach for the buttons.
 */
const PHONE_MAIN: ButtonId[] = ['studies', 'WindowLevel', 'StackScroll', 'Zoom', 'Pan', 'Length'];
/**
 * Phones: everything else in the row below, which scrolls sideways, in the
 * order it is wanted: the series and the report first, in view without
 * sliding, then the other measurements, undoing a view, annotating, the view,
 * the layout and MPR (Crosshairs beside it), and the panels and files last.
 */
const PHONE_MORE: ButtonId[] = [
  'series',
  'report',
  'measurements',
  'EllipticalROI',
  'Probe',
  'reset',
  'ArrowAnnotate',
  'Eraser',
  'invert',
  'cine',
  'rotate',
  'Magnify',
  'layout',
  'mpr',
  'Crosshairs',
  'metadata',
  'upload',
  'issues',
];

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex h-full items-center gap-0.5">
      {children}
    </div>
  );
}

const Divider = () => <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-line" />;

/**
 * Opens and closes the report editor beside the image. While it is closed, a
 * dot on it says the open study's report has a draft to carry on with.
 */
function ReportButton() {
  const isOpen = useViewerStore((s) => s.isReportPanelOpen);
  const toggleReportPanel = useViewerStore((s) => s.toggleReportPanel);
  const hasDraft = useViewerStore((s) => selectHasReportDraft(s, selectOpenStudy(s)?.studyInstanceUID));
  const showDraft = hasDraft && !isOpen;

  return (
    <ToolbarButton
      icon={FileText}
      label={isOpen ? 'Hide report' : showDraft ? 'Write report (draft kept)' : 'Write report'}
      text="Report"
      pressed={isOpen}
      onClick={toggleReportPanel}
      badge={
        showDraft && (
          <span
            aria-hidden
            data-testid="report-draft-dot"
            // On the icon's top right corner: the icon, gap and label (30px) are centred in the button.
            className="pointer-events-none absolute top-[calc(50%-17px)] left-[calc(50%+4px)] size-2 rounded-full bg-accent ring-2 ring-panel"
          />
        )
      }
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
 * The viewer's toolbar: study navigation, the left-button tool, view
 * actions, loading files and the side panels. Every button acts on the
 * viewer; nothing here is decorative.
 *
 * Across the top of the image in groups, the tools sliding sideways when
 * there is not room for all of them. On phones it is at the bottom, in two
 * rows: the tools used most, always in view, over a row of the rest that
 * scrolls sideways.
 */
export function ViewerToolbar() {
  const isPhone = useMediaQuery(PHONE_QUERY);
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

  const toolButton = (tool: ToolId) => {
    const { label, text, icon } = TOOLS[tool];
    // Measuring and the Magnify lens on reformatted planes are not supported yet.
    const unavailable = isMprOpen && !isToolAvailable(tool, 'mpr');
    return (
      <ToolbarButton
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
  };

  const button = (id: ButtonId): ReactNode => {
    switch (id) {
      case 'series':
        return (
          <ToolbarButton
            icon={PanelLeft}
            label={isSeriesPanelOpen ? 'Hide series panel' : 'Show series panel'}
            text="Series"
            pressed={isSeriesPanelOpen}
            onClick={toggleSeriesPanel}
          />
        );
      case 'Crosshairs':
        return isMprOpen ? toolButton(id) : null;
      case 'measurements':
        return <MeasurementMenu />;
      case 'layout':
        return <LayoutPicker />;
      case 'mpr':
        return (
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
        );
      case 'cine':
        return (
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
        );
      case 'rotate':
        // Rotation and flips on reformatted planes are not supported yet.
        return <RotateMenu disabled={!isReady || isMprOpen} hint={isMprOpen ? 'Not available in MPR' : undefined} />;
      case 'invert':
        return (
          <ToolbarButton
            icon={Contrast}
            label="Invert"
            text="Invert"
            shortcut={SHORTCUT_LABELS.invert}
            pressed={inverted}
            disabled={!isReady}
            onClick={() => toggleInvert()}
          />
        );
      case 'reset':
        return (
          <ToolbarButton
            icon={RotateCcw}
            label="Reset view"
            text="Reset View"
            shortcut={SHORTCUT_LABELS.reset}
            disabled={!isReady}
            onClick={() => resetView()}
          />
        );
      case 'studies':
        return <ToolbarButton icon={LayoutList} label="Back to the study list" text="Studies" onClick={showStudyList} />;
      case 'upload':
        return (
          <ToolbarButton
            icon={Upload}
            label="Upload"
            text="Upload"
            tone="primary"
            disabled={isImporting}
            onClick={() => setUploadDialogOpen(true)}
          />
        );
      case 'issues':
        return <ImportIssuesButton />;
      case 'metadata':
        return (
          <ToolbarButton
            icon={Info}
            label={isMetadataPanelOpen ? 'Hide metadata panel' : 'Show metadata panel'}
            text="Metadata"
            pressed={isMetadataPanelOpen}
            onClick={toggleMetadataPanel}
          />
        );
      case 'report':
        return <ReportButton />;
      default:
        return toolButton(id);
    }
  };
  const buttons = (ids: ButtonId[]) => ids.map((id) => <Fragment key={id}>{button(id)}</Fragment>);

  if (isPhone) {
    return (
      <div
        role="toolbar"
        aria-label="Image tools"
        className="order-last flex shrink-0 flex-col border-t border-line bg-panel px-1.5 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]"
      >
        {/*
         * Shared out evenly across the width, none narrower than its label
         * (and no wider minimum, so six fit on the narrowest phones): there,
         * Window Level and Stack Scroll take a little more.
         */}
        <div
          role="group"
          aria-label="Main tools"
          className="grid h-11 grid-cols-[repeat(6,minmax(max-content,1fr))] gap-0.5 *:min-w-0 *:px-0.5"
        >
          {buttons(PHONE_MAIN)}
        </div>
        {/*
         * Edge to edge, with an arrow at each end to slide it; a finger
         * swipes it too. Each button is as wide as its label, and at least
         * as wide as the main ones on a common phone.
         */}
        <ToolScroller
          label="More tools"
          compact
          className="-mx-1.5 mt-1 h-12 border-t border-line pt-1"
          rowClassName="grid h-full w-max auto-cols-max grid-flow-col gap-0.5 px-1.5 *:min-w-17"
        >
          {buttons(PHONE_MORE)}
        </ToolScroller>
      </div>
    );
  }

  return (
    <div
      role="toolbar"
      aria-label="Image tools"
      className="@container flex h-12 shrink-0 items-center border-b border-line bg-panel px-1.5 py-1"
    >
      {/*
       * The app's name, above the series panel and exactly its width,
       * so every tool starts where the image does. Edge to edge (cancelling
       * the toolbar's padding) so its border meets the panel's. A click goes
       * back to the study list, like the Studies button.
       */}
      <div
        className={cn(
          '-my-1 -ml-1.5 mr-1 flex shrink-0 items-center justify-center self-stretch border-r border-line',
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
        <Group label="Navigation">{button('series')}</Group>
        <Divider />
        <Group label="Manipulation tools">{buttons(MANIPULATION)}</Group>
        <Divider />
        <Group label="Measurement tools">{buttons(MEASUREMENT)}</Group>
        <Divider />
        <Group label="Layout">{buttons(['layout', 'mpr'])}</Group>
        <Divider />
        <Group label="Cine">{button('cine')}</Group>
        <Divider />
        <Group label="View actions">{buttons(['rotate', 'invert', 'reset'])}</Group>

        <div className="ml-auto flex h-full items-center pl-2">
          <Divider />
          <Group label="Studies and files">{buttons(['studies', 'upload', 'issues', 'metadata'])}</Group>
          <Divider />
          {/* The report last, at the right end, beside the panel it opens. */}
          {button('report')}
        </div>
      </ToolScroller>
    </div>
  );
}
