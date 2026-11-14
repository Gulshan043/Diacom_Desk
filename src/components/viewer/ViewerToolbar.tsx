'use client';

import {
  ChevronLeft,
  ChevronRight,
  Circle,
  Contrast,
  DraftingCompass,
  Hand,
  RotateCcw,
  Ruler,
  SunMedium,
  ZoomIn,
  type LucideIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import type { PrimaryTool } from '@/lib/cornerstone/toolPlan';
import { SHORTCUT_LABELS } from '@/lib/shortcuts';
import { resetView, selectTool, stepImage, toggleInvert } from '@/services/viewerService';
import { selectSelectedSeries, useViewerStore } from '@/store/viewerStore';

interface ToolDefinition {
  tool: PrimaryTool;
  label: string;
  short: string;
  icon: LucideIcon;
}

const MANIPULATION: ToolDefinition[] = [
  { tool: 'WindowLevel', label: 'Window/Level', short: 'W/L', icon: SunMedium },
  { tool: 'Zoom', label: 'Zoom', short: 'Zoom', icon: ZoomIn },
  { tool: 'Pan', label: 'Pan', short: 'Pan', icon: Hand },
];

const MEASUREMENT: ToolDefinition[] = [
  { tool: 'Length', label: 'Length measurement', short: 'Length', icon: Ruler },
  { tool: 'Angle', label: 'Angle measurement', short: 'Angle', icon: DraftingCompass },
  { tool: 'EllipticalROI', label: 'Elliptical ROI', short: 'Ellipse', icon: Circle },
];

function ToolbarButton({
  icon: Icon,
  label,
  text,
  shortcut,
  pressed,
  disabled,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  text?: string;
  shortcut?: string;
  pressed?: boolean;
  disabled?: boolean;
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
        'inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[13px] font-medium transition-colors @max-md:px-1.5',
        'focus-visible:outline-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-40',
        pressed
          ? 'bg-accent-soft text-accent ring-1 ring-accent/40 ring-inset'
          : 'text-fg-muted hover:bg-raised hover:text-fg',
      )}
    >
      <Icon aria-hidden className="size-4" strokeWidth={1.75} />
      {/* Labels depend on the toolbar's own width (side panels may be open). */}
      {text && <span className="hidden @3xl:inline">{text}</span>}
    </button>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-0.5">
      {children}
    </div>
  );
}

const Divider = () => <span aria-hidden className="mx-1.5 h-5 w-px shrink-0 bg-line @max-md:mx-0.5" />;

/** Viewer toolbar: the left-button tool, view actions and slice navigation. */
export function ViewerToolbar() {
  const activeTool = useViewerStore((s) => s.activeTool);
  const isReady = useViewerStore((s) => s.viewport.status === 'ready');
  const inverted = useViewerStore((s) => s.viewport.status === 'ready' && s.viewport.view.inverted);
  const index = useViewerStore((s) => s.currentImageIndex);
  const total = useViewerStore((s) => selectSelectedSeries(s)?.instanceIds.length ?? 0);

  return (
    <div
      role="toolbar"
      aria-label="Image tools"
      className="@container flex h-11 shrink-0 items-center overflow-x-auto border-b border-line bg-panel px-2"
    >
      {[
        { label: 'Image tools', tools: MANIPULATION },
        { label: 'Measurement tools', tools: MEASUREMENT },
      ].map((group) => (
        <div key={group.label} className="flex items-center">
          <Group label={group.label}>
            {group.tools.map(({ tool, label, short, icon }) => (
              <ToolbarButton
                key={tool}
                icon={icon}
                label={label}
                text={short}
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
          text="Reset"
          shortcut={SHORTCUT_LABELS.reset}
          disabled={!isReady}
          onClick={resetView}
        />
      </Group>

      <div className="ml-auto flex items-center gap-1 pl-3 @max-md:gap-0 @max-md:pl-1">
        <ToolbarButton
          icon={ChevronLeft}
          label="Previous image"
          shortcut="↑"
          disabled={!isReady || index <= 0}
          onClick={() => stepImage(-1)}
        />
        <span
          className="min-w-[4.5rem] text-center text-[13px] text-fg tabular-nums @max-md:min-w-0 @max-md:px-0.5 @max-md:text-xs"
          aria-live="polite"
        >
          {total > 0 ? `${index + 1} / ${total}` : '–'}
          <span className="sr-only"> images</span>
        </span>
        <ToolbarButton
          icon={ChevronRight}
          label="Next image"
          shortcut="↓"
          disabled={!isReady || index >= total - 1}
          onClick={() => stepImage(1)}
        />
      </div>
    </div>
  );
}
