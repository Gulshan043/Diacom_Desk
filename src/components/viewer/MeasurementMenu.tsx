'use client';

import {
  ChevronDown,
  Circle,
  DraftingCompass,
  Footprints,
  HeartPulse,
  Lasso,
  Magnet,
  Pencil,
  Pentagon,
  RulerDimensionLine,
  Spline,
  Type,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { onMenuKeyDown, useAnchoredPopup } from '@/hooks/useAnchoredPopup';
import { cn } from '@/lib/cn';
import { isToolAvailable, type MeasurementTool } from '@/lib/cornerstone/toolPlan';
import { SHORTCUT_LABELS } from '@/lib/shortcuts';
import { selectTool, toggleTool } from '@/services/viewerService';
import { useViewerStore } from '@/store/viewerStore';
import {
  BidirectionalIcon,
  CobbAngleIcon,
  FlexpolyIcon,
  GoniometryIcon,
  HeightDifferenceIcon,
  PolylineIcon,
  RectangleRoiIcon,
  TtTgIcon,
  VertebraAngleIcon,
} from './measurementIcons';
import { ToolbarButton } from './ToolbarButton';

interface MenuTool {
  tool: MeasurementTool;
  /** Accessible name and tooltip of the button while it shows this tool, and the entry's tooltip: how to draw it. */
  label: string;
  /** The menu entry. */
  text: string;
  icon: LucideIcon;
}

const ANGLE: MenuTool = { tool: 'Angle', label: 'Angle measurement', text: 'Angle', icon: DraftingCompass };

/** The Measurement menu's tools, in menu order. */
const MENU_TOOLS: readonly MenuTool[] = [
  ANGLE,
  { tool: 'CobbAngle', label: 'Cobb angle measurement', text: 'Cobb Angle', icon: CobbAngleIcon },
  {
    tool: 'Bidirectional',
    label: 'Bidirectional measurement (long and short axis)',
    text: 'Bidirectional',
    icon: BidirectionalIcon,
  },
  { tool: 'RectangleROI', label: 'Rectangle ROI', text: 'Rectangle', icon: RectangleRoiIcon },
  { tool: 'CircleROI', label: 'Circle ROI', text: 'Circle', icon: Circle },
  { tool: 'PlanarFreehandROI', label: 'Freehand ROI (draw the outline)', text: 'Freehand ROI', icon: Lasso },
  {
    tool: 'SplineROI',
    label: 'Spline ROI (click points; click the first again to close)',
    text: 'Spline ROI',
    icon: Spline,
  },
  {
    tool: 'LivewireContour',
    label: 'Livewire (click points; the outline follows edges; click the first again to close)',
    text: 'Livewire tool',
    icon: Magnet,
  },
  {
    tool: 'Height',
    label: 'Height difference (vertical distance)',
    text: 'Height Difference',
    icon: HeightDifferenceIcon,
  },
  { tool: 'Label', label: 'Text (click where it goes)', text: 'Text', icon: Type },
  { tool: 'Pencil', label: 'Pencil (freehand line)', text: 'Pencil', icon: Pencil },
  { tool: 'Polyline', label: 'Polyline (click points; double-click to finish)', text: 'Polyline', icon: PolylineIcon },
  {
    tool: 'Flatfoot',
    label: 'Flatfoot (click the calcaneus, the talonavicular joint, then the first metatarsal head)',
    text: 'Flatfoot',
    icon: Footprints,
  },
  {
    tool: 'CTR',
    label: 'Cardiothoracic ratio (draw the heart width, then the chest width)',
    text: 'CTR',
    icon: HeartPulse,
  },
  { tool: 'Goniometry', label: 'Goniometry (draw two lines)', text: 'Goniometry', icon: GoniometryIcon },
  {
    tool: 'VertebraAngle',
    label: 'Vertebra angle (draw along the end plate)',
    text: 'Vertebra Angle',
    icon: VertebraAngleIcon,
  },
  {
    tool: 'TTTG',
    label: 'TT-TG (draw the posterior condylar line, then from the trochlear groove to the tibial tuberosity)',
    text: 'TT-TG',
    icon: TtTgIcon,
  },
  { tool: 'Ruler', label: 'Ruler (with cm and mm ticks)', text: 'Ruler', icon: RulerDimensionLine },
  {
    tool: 'ClosedPolygon',
    label: 'Closed polygon (click points; click the first again to close)',
    text: 'Closed Polygon',
    icon: Pentagon,
  },
  {
    tool: 'Flexpoly',
    label: 'Flexpoly (click points; a smooth shape you bend by dragging them; click the first again to close)',
    text: 'Flexpoly',
    icon: FlexpolyIcon,
  },
];

/**
 * Measurement: a split button. Its main part uses the menu tool it shows (a
 * second click turns it off, like the other tool buttons); the arrow opens
 * the menu: Angle, Cobb Angle, Bidirectional, Rectangle, Circle, and the
 * outline, line, text and orthopaedic tools after them. It shows
 * the menu tool in use, else the last one used (Angle at first), so the
 * tool used most needs one click. Not available in MPR.
 */
export function MeasurementMenu() {
  const [open, setOpen] = useState(false);
  const activeTool = useViewerStore((s) => s.activeTool);
  const isMprOpen = useViewerStore((s) => s.mpr !== null);

  const [lastTool, setLastTool] = useState<MeasurementTool>('Angle');
  const active = MENU_TOOLS.find((entry) => entry.tool === activeTool);
  // Chosen here, by its key, or by the main part: the button keeps showing it afterwards.
  if (active && active.tool !== lastTool) setLastTool(active.tool);
  const shown = active ?? MENU_TOOLS.find((entry) => entry.tool === lastTool) ?? ANGLE;

  // Measuring on reformatted planes is not supported yet.
  const unavailable = isMprOpen && !isToolAvailable(shown.tool, 'mpr');

  // Fixed under its button; outside clicks and Escape close.
  const { anchorRef, popupRef, position, close } = useAnchoredPopup(open, () => setOpen(false));

  // Opening focuses the tool in use, else the first entry, for the keyboard.
  useEffect(() => {
    if (!open) return;
    const menu = popupRef.current;
    (menu?.querySelector<HTMLButtonElement>('[aria-checked="true"]') ?? menu?.querySelector('button'))?.focus();
  }, [open, popupRef]);

  // Closed if MPR opens.
  if (open && unavailable) setOpen(false);

  const choose = (tool: MeasurementTool) => {
    // Choosing the tool in use keeps it, unlike a second click on a button.
    selectTool(tool);
    close(true);
  };

  return (
    <div ref={anchorRef} className="flex h-full max-sm:w-full">
      <ToolbarButton
        icon={shown.icon}
        label={shown.label}
        text="Measurement"
        shortcut={SHORTCUT_LABELS[shown.tool]}
        pressed={active !== undefined}
        disabled={unavailable}
        hint={unavailable ? 'Not available in MPR' : undefined}
        className="rounded-r-none max-sm:min-w-0 max-sm:flex-1"
        onClick={() => toggleTool(shown.tool)}
      />
      <button
        type="button"
        title="More measurement tools"
        aria-label="More measurement tools"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={unavailable}
        onClick={() => (open ? close() : setOpen(true))}
        className={cn(
          'flex h-full w-4 shrink-0 items-center justify-center rounded-r-md transition-colors',
          'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent disabled:opacity-40',
          open ? 'bg-raised text-fg' : 'text-fg-muted hover:bg-raised hover:text-fg',
        )}
      >
        <ChevronDown aria-hidden className="size-3" strokeWidth={2} />
      </button>
      {open && (
        <div
          ref={popupRef}
          role="menu"
          aria-label="Measurement menu"
          onKeyDown={(event) => onMenuKeyDown(event, popupRef, close)}
          // Twenty entries: scrolls when the window is too short for all of them.
          className="fixed z-50 max-h-[calc(100dvh-5rem)] min-w-52 overflow-y-auto rounded-lg border border-line-strong bg-panel p-1 shadow-2xl shadow-black/60"
          style={position}
        >
          {MENU_TOOLS.map(({ tool, label, text, icon: Icon }) => {
            const checked = tool === activeTool;
            const key = SHORTCUT_LABELS[tool];
            return (
              <button
                key={tool}
                type="button"
                role="menuitemradio"
                aria-checked={checked}
                aria-keyshortcuts={key}
                title={label}
                onClick={() => choose(tool)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors',
                  'hover:bg-raised focus-visible:bg-raised focus-visible:outline-none',
                  checked ? 'text-accent' : 'text-fg',
                )}
              >
                <Icon aria-hidden className={cn('size-4', !checked && 'text-fg-muted')} strokeWidth={1.6} />
                <span className="flex-1">{text}</span>
                {key && <kbd className="font-sans text-[11px] text-fg-muted">{key}</kbd>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
