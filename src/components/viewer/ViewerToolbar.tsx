'use client';

import {
  Circle,
  Contrast,
  DraftingCompass,
  FileText,
  FolderOpen,
  Hand,
  Info,
  Layers,
  LayoutList,
  PanelLeft,
  RotateCcw,
  Ruler,
  SunMedium,
  Upload,
  X,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { PrimaryTool } from '@/lib/cornerstone/toolPlan';
import { SHORTCUT_LABELS } from '@/lib/shortcuts';
import { chooseAndImport, clearDataset } from '@/services/intakeService';
import { resetView, selectTool, toggleInvert } from '@/services/viewerService';
import { useViewerStore } from '@/store/viewerStore';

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
];

const MEASUREMENT: ToolDefinition[] = [
  { tool: 'Length', label: 'Length measurement', text: 'Length', icon: Ruler },
  { tool: 'Angle', label: 'Angle measurement', text: 'Angle', icon: DraftingCompass },
  { tool: 'EllipticalROI', label: 'Elliptical ROI', text: 'Ellipse', icon: Circle },
];

function ToolbarButton({
  icon: Icon,
  label,
  text,
  shortcut,
  pressed,
  disabled,
  badge,
  tone = 'default',
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  text: string;
  shortcut?: string;
  pressed?: boolean;
  disabled?: boolean;
  badge?: ReactNode;
  tone?: 'default' | 'primary';
  onClick: () => void;
}) {
  const title = shortcut ? `${label} (${shortcut})` : label;
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'relative flex h-full min-w-14 shrink-0 flex-col items-center justify-center gap-1 rounded-md px-1.5 transition-colors',
        'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent',
        'disabled:pointer-events-none disabled:opacity-40 @max-[68rem]:min-w-0 @max-[68rem]:px-1 @max-[58rem]:min-w-10',
        pressed
          ? 'bg-accent-soft text-accent ring-1 ring-accent/40 ring-inset'
          : tone === 'primary'
            ? 'text-accent hover:bg-accent-soft'
            : 'text-fg-muted hover:bg-raised hover:text-fg',
      )}
    >
      <Icon aria-hidden className="size-5" strokeWidth={1.6} />
      {/* Labels depend on the toolbar's own width (side panels may be open). */}
      <span
        aria-hidden
        className="text-[11px] leading-none font-medium whitespace-nowrap @max-[68rem]:text-[10px] @max-[58rem]:hidden"
      >
        {text}
      </span>
      {badge}
    </button>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex h-full items-center gap-0.5">
      {children}
    </div>
  );
}

const Divider = () => <span aria-hidden className="mx-1 h-8 w-px shrink-0 bg-line @max-[68rem]:mx-0.5" />;

function ImportReportButton() {
  const issueCount = useViewerStore((s) => s.issues.length);
  const hasErrors = useViewerStore((s) => s.issues.some((issue) => issue.severity === 'error'));
  const setOpen = useViewerStore((s) => s.setImportReportOpen);

  return (
    <ToolbarButton
      icon={FileText}
      label={issueCount > 0 ? `Import report (${issueCount} files not loaded)` : 'Import report'}
      text="Report"
      onClick={() => setOpen(true)}
      badge={
        issueCount > 0 && (
          <span
            aria-hidden
            className={cn(
              'pointer-events-none absolute top-1 right-1.5 min-w-4 rounded-full px-1 text-center text-[10px] leading-4 font-semibold text-black tabular-nums',
              hasErrors ? 'bg-danger' : 'bg-warn',
            )}
          >
            {issueCount > 99 ? '99+' : issueCount}
          </span>
        )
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
  const isReady = useViewerStore((s) => s.viewport.status === 'ready');
  const inverted = useViewerStore((s) => s.viewport.status === 'ready' && s.viewport.view.inverted);
  const isImporting = useViewerStore((s) => s.intake.status === 'running');
  const showStudyList = useViewerStore((s) => s.showStudyList);
  const isSeriesPanelOpen = useViewerStore((s) => s.isSeriesPanelOpen);
  const toggleSeriesPanel = useViewerStore((s) => s.toggleSeriesPanel);
  const isMetadataPanelOpen = useViewerStore((s) => s.isMetadataPanelOpen);
  const toggleMetadataPanel = useViewerStore((s) => s.toggleMetadataPanel);

  return (
    <div
      role="toolbar"
      aria-label="Image tools"
      className="@container flex h-16 shrink-0 items-center overflow-x-auto border-b border-line bg-panel px-1.5 py-1.5"
    >
      <Group label="Navigation">
        <ToolbarButton icon={LayoutList} label="Back to the study list" text="Studies" onClick={showStudyList} />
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
        { label: 'Manipulation tools', tools: MANIPULATION },
        { label: 'Measurement tools', tools: MEASUREMENT },
      ].map((group) => (
        <div key={group.label} className="flex h-full items-center">
          <Group label={group.label}>
            {group.tools.map(({ tool, label, text, icon }) => (
              <ToolbarButton
                key={tool}
                icon={icon}
                label={label}
                text={text}
                shortcut={SHORTCUT_LABELS[tool]}
                pressed={activeTool === tool}
                onClick={() => selectTool(tool)}
              />
            ))}
          </Group>
          <Divider />
        </div>
      ))}
      <Group label="View actions">
        <ToolbarButton
          icon={Contrast}
          label="Invert"
          text="Invert"
          shortcut={SHORTCUT_LABELS.invert}
          pressed={inverted}
          disabled={!isReady}
          onClick={toggleInvert}
        />
        <ToolbarButton
          icon={RotateCcw}
          label="Reset view"
          text="Reset View"
          shortcut={SHORTCUT_LABELS.reset}
          disabled={!isReady}
          onClick={resetView}
        />
      </Group>

      <div className="ml-auto flex h-full items-center pl-2 @max-[68rem]:pl-0.5">
        <Divider />
        <Group label="Files">
          <ToolbarButton
            icon={Upload}
            label="Upload DICOM"
            text="Upload DICOM"
            tone="primary"
            disabled={isImporting}
            onClick={() => void chooseAndImport()}
          />
          <ToolbarButton
            icon={FolderOpen}
            label="Upload folder"
            text="Upload Folder"
            disabled={isImporting}
            onClick={() => void chooseAndImport({ directory: true })}
          />
          <ImportReportButton />
          <ToolbarButton icon={X} label="Close all images" text="Close" disabled={isImporting} onClick={clearDataset} />
        </Group>
        <Divider />
        <ToolbarButton
          icon={Info}
          label={isMetadataPanelOpen ? 'Hide metadata panel' : 'Show metadata panel'}
          text="Metadata"
          pressed={isMetadataPanelOpen}
          onClick={toggleMetadataPanel}
        />
      </div>
    </div>
  );
}
