'use client';

import {
  Circle,
  Crosshair,
  DraftingCompass,
  Footprints,
  HeartPulse,
  Lasso,
  Magnet,
  MessageSquareText,
  Pencil,
  Pentagon,
  Ruler,
  RulerDimensionLine,
  Spline,
  Trash2,
  Type,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useMemo } from 'react';
import { IconButton } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import {
  BidirectionalIcon,
  CobbAngleIcon,
  EllipseRoiIcon,
  FlexpolyIcon,
  GoniometryIcon,
  HeightDifferenceIcon,
  PolylineIcon,
  RectangleRoiIcon,
  TtTgIcon,
  VertebraAngleIcon,
} from '@/components/viewer/measurementIcons';
import { MEASUREMENT_LABELS } from '@/lib/cornerstone/measurements';
import type { MeasurementTool } from '@/lib/cornerstone/toolPlan';
import { plural } from '@/lib/path';
import { clearMeasurementsOnInstance, deleteMeasurements, selectMeasurement } from '@/services/viewerService';
import { selectSelectedSeries, useViewerStore } from '@/store/viewerStore';

const ICONS: Record<MeasurementTool, LucideIcon> = {
  Length: Ruler,
  Angle: DraftingCompass,
  CobbAngle: CobbAngleIcon,
  Bidirectional: BidirectionalIcon,
  EllipticalROI: EllipseRoiIcon,
  RectangleROI: RectangleRoiIcon,
  CircleROI: Circle,
  PlanarFreehandROI: Lasso,
  SplineROI: Spline,
  LivewireContour: Magnet,
  Height: HeightDifferenceIcon,
  Label: Type,
  Pencil: Pencil,
  Polyline: PolylineIcon,
  Flatfoot: Footprints,
  CTR: HeartPulse,
  Goniometry: GoniometryIcon,
  VertebraAngle: VertebraAngleIcon,
  TTTG: TtTgIcon,
  Ruler: RulerDimensionLine,
  ClosedPolygon: Pentagon,
  Flexpoly: FlexpolyIcon,
  Probe: Crosshair,
  ArrowAnnotate: MessageSquareText,
};

/** Measurements drawn on the displayed image, mirrored from Cornerstone. */
export function MeasurementsSection({ instanceId }: { instanceId: string }) {
  const all = useViewerStore((s) => s.measurements);
  const series = useViewerStore(selectSelectedSeries);

  const { here, elsewhereInSeries } = useMemo(() => {
    const inSeries = new Set(series?.instanceIds ?? []);
    return {
      here: all.filter((m) => m.instanceId === instanceId),
      elsewhereInSeries: all.filter((m) => m.instanceId !== instanceId && m.instanceId && inSeries.has(m.instanceId))
        .length,
    };
  }, [all, instanceId, series]);

  return (
    <section aria-labelledby="measurements-title" className="border-b border-line px-4 py-3.5">
      <div className="mb-2 flex items-center justify-between">
        <h3 id="measurements-title" className="text-[11px] font-semibold tracking-wider text-fg-faint uppercase">
          Measurements <span className="pl-1 tabular-nums">{here.length}</span>
        </h3>
        {here.length > 0 && (
          <IconButton
            icon={Trash2}
            label="Delete all measurements on this image"
            className="-my-1 size-7"
            onClick={() => clearMeasurementsOnInstance(instanceId)}
          />
        )}
      </div>

      {here.length === 0 ? (
        <p className="text-xs leading-relaxed text-fg-muted">
          None on this image. Choose Length (L), Ellipse (E), Annotate (T) or a tool from the Measurement menu, and draw on the image.
        </p>
      ) : (
        <ul className="-mx-1.5 space-y-0.5">
          {here.map((m) => {
            const Icon = ICONS[m.tool];
            return (
              <li
                key={m.uid}
                className={cn(
                  'group flex items-start gap-2 rounded-md px-1.5 py-1',
                  m.selected ? 'bg-accent-soft ring-1 ring-accent/40 ring-inset' : 'hover:bg-raised',
                )}
              >
                <button
                  type="button"
                  onClick={() => selectMeasurement(m.uid)}
                  aria-pressed={m.selected}
                  className="flex min-w-0 flex-1 items-start gap-2 text-left focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <Icon aria-hidden className="mt-0.5 size-3.5 shrink-0 text-accent" strokeWidth={2} />
                  <span className="min-w-0">
                    <span className="block text-[11px] text-fg-faint">{MEASUREMENT_LABELS[m.tool]}</span>
                    <span className="block text-[13px] text-fg tabular-nums">{m.value}</span>
                    {m.detail && <span className="block text-[11px] text-fg-muted tabular-nums">{m.detail}</span>}
                  </span>
                </button>
                <IconButton
                  icon={X}
                  label={`Delete ${MEASUREMENT_LABELS[m.tool].toLowerCase()} measurement`}
                  className="size-6 shrink-0 opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
                  onClick={() => deleteMeasurements([m.uid])}
                />
              </li>
            );
          })}
        </ul>
      )}

      {elsewhereInSeries > 0 && (
        <p className="mt-2 text-[11px] text-fg-faint">
          {plural(elsewhereInSeries, 'more measurement', 'more measurements')} on other images in this series.
        </p>
      )}
      {here.length > 0 && (
        <p className="mt-2 text-[11px] text-fg-faint">Select a measurement and press Delete to remove it.</p>
      )}
    </section>
  );
}
