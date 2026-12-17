'use client';

import { LoaderCircle, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { resolveImageIds } from '@/lib/cornerstone/imageIds';
import { MprCancelled, MprSession, createMprVolume, releaseMprVolume } from '@/lib/cornerstone/mprViewport';
import { ViewportTools } from '@/lib/cornerstone/viewportTools';
import { formatNumber, formatPersonName } from '@/lib/dicom/format';
import { MPR_PLANE_COLORS, MPR_PLANE_LABELS, MPR_PLANES } from '@/lib/dicom/mpr';
import { orientationLabels } from '@/lib/dicom/orientation';
import { FileUnavailableError, logLoadError } from '@/lib/sources/fileSource';
import { attachMprSession } from '@/services/mprService';
import { attachTools } from '@/services/viewerService';
import { findSeries, useViewerStore } from '@/store/viewerStore';
import { MprScrollbar } from './SliceScrollbar';
import { TouchLoupe } from './TouchLoupe';

/* Same look as the stack overlay: white sans with a dark halo, scaled to the pane. */
const text =
  'font-sans text-[13px] leading-[1.35] font-normal text-white tabular-nums ' +
  '[text-shadow:0_1px_2px_rgb(0_0_0/0.95),0_0_3px_rgb(0_0_0/0.8)] ' +
  '@max-[36rem]:text-[12px] @max-[24rem]:text-[10px]';

function Corner({ className, children }: { className: string; children: ReactNode }) {
  return <div className={cn('absolute flex max-w-[48%] flex-col', text, className)}>{children}</div>;
}

/** Overlay text of one plane: its name, slice position, presentation and orientation. */
function MprOverlay({ plane }: { plane: number }) {
  const state = useViewerStore((s) => s.mpr?.planes[plane] ?? null);
  const series = useViewerStore((s) => findSeries(s.studies, s.mpr?.seriesUID ?? null));
  const patient = useViewerStore((s) => {
    const first = series?.instanceIds[0];
    return first ? s.instances[first]?.metadata : undefined;
  });
  if (!state || !series) return null;
  const name = MPR_PLANES[plane] ?? 'axial';
  const labels = orientationLabels(state.orientation);
  const wl = state.view.windowLevel;

  return (
    <div aria-hidden data-testid="mpr-overlay" className="@container pointer-events-none absolute inset-0 select-none">
      <Corner className="top-2 left-3">
        <span className="truncate font-semibold" style={{ color: MPR_PLANE_COLORS[name] }}>
          {MPR_PLANE_LABELS[name]}
        </span>
        {patient && <span className="truncate">{formatPersonName(patient.patientName) ?? 'Unknown patient'}</span>}
      </Corner>
      <Corner className="top-2 right-3 items-end text-right">
        <span className="truncate">{series.seriesDescription ?? 'Untitled series'}</span>
        <span className="truncate">MPR</span>
      </Corner>
      <Corner className="bottom-2 left-3">
        <span>
          Slice {state.sliceIndex + 1} / {state.sliceCount}
        </span>
      </Corner>
      <Corner className="right-3 bottom-2 items-end text-right">
        {wl && (
          <span>
            W {Math.round(wl.windowWidth)} L {Math.round(wl.windowCenter)}
            {state.view.inverted && ' · INV'}
          </span>
        )}
        <span>Zoom {formatNumber(Math.round(state.view.zoom * 100))}%</span>
      </Corner>
      {labels && (
        <div className={cn(text, 'text-[13px] font-semibold text-accent-strong')}>
          <span className="absolute top-2 left-1/2 -translate-x-1/2">{labels.top}</span>
          <span className="absolute bottom-2 left-1/2 -translate-x-1/2">{labels.bottom}</span>
          <span className="absolute top-1/2 left-3 -translate-y-1/2">{labels.left}</span>
          <span className="absolute top-1/2 right-3 -translate-y-1/2">{labels.right}</span>
        </div>
      )}
    </div>
  );
}

/** Building the volume, or why it could not be built. Covers all three planes. */
function MprStatus() {
  const load = useViewerStore((s) => s.mpr?.load);
  const closeMpr = useViewerStore((s) => s.closeMpr);
  if (!load || load.status === 'ready') return null;

  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/80 p-6 text-center">
      {load.status === 'loading' ? (
        <div role="status" className="w-full max-w-xs">
          <p className="flex items-center justify-center gap-2 text-[13px] font-medium text-fg">
            <LoaderCircle aria-hidden className="size-4 animate-spin text-accent" />
            Building the 3D volume…
          </p>
          <div
            role="progressbar"
            aria-label="Images loaded for MPR"
            aria-valuemin={0}
            aria-valuemax={load.total}
            aria-valuenow={load.loaded}
            className="mt-3 h-1 overflow-hidden rounded-full bg-line"
          >
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-150"
              style={{ width: `${load.total ? (load.loaded / load.total) * 100 : 0}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-fg-muted tabular-nums">
            {load.loaded} / {load.total} images
          </p>
          <Button variant="ghost" size="sm" className="mt-3" onClick={closeMpr}>
            Cancel
          </Button>
        </div>
      ) : (
        <div role="alert" className="flex max-w-sm flex-col items-center gap-3 text-[13px] text-fg-muted">
          <TriangleAlert aria-hidden className="size-7 text-warn" strokeWidth={1.5} />
          <p className="font-medium text-fg">MPR is not available for this series</p>
          <p className="leading-relaxed">{load.message}</p>
          <Button size="sm" onClick={closeMpr}>
            Back to slices
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * Multiplanar reconstruction of one series: axial, sagittal and coronal
 * planes side by side, each scrolled on its own, linked by the Crosshairs
 * tool and sharing window/level. Owns its rendering engine, tool group and
 * volume; all three are released when MPR closes. Loaded with next/dynamic
 * (ssr: false), after Cornerstone has been initialised.
 */
export default function MprView() {
  const seriesUID = useViewerStore((s) => s.mpr?.seriesUID ?? null);
  const activePlane = useViewerStore((s) => s.mpr?.activePlane ?? 0);
  const setActiveMprPlane = useViewerStore((s) => s.setActiveMprPlane);
  const elements = useRef<(HTMLDivElement | null)[]>([null, null, null]);

  useEffect(() => {
    const panes = elements.current;
    if (!seriesUID || panes.some((element) => !element)) return;
    const state = useViewerStore.getState();
    const series = findSeries(state.studies, seriesUID);
    if (!series) return;

    let cancelled = false;
    let volumeId: string | null = null;
    let detachMpr: (() => void) | null = null;
    let detachTools: (() => void) | null = null;
    let tools: ViewportTools | null = null;
    const session = MprSession.create(panes as HTMLDivElement[]);
    const observer = new ResizeObserver(() => session.resize());
    for (const element of panes) observer.observe(element as HTMLDivElement);

    const run = async () => {
      const imageIds = await resolveImageIds(series.instanceIds.map((id) => state.instances[id]?.fileId ?? ''));
      if (cancelled) return;
      volumeId = await createMprVolume(
        imageIds,
        (loaded, total) => {
          if (!cancelled) useViewerStore.getState().setMprLoad({ status: 'loading', loaded, total });
        },
        () => cancelled,
      );
      if (cancelled) return;
      await session.setVolume(volumeId);
      if (cancelled) return;

      // Tools join once the planes show the volume: Crosshairs places its centre from their cameras.
      tools = ViewportTools.create('mpr', {
        lineColor: (viewportId) => MPR_PLANE_COLORS[MPR_PLANES[session.viewportIds.indexOf(viewportId)] ?? 'axial'],
      });
      for (const viewportId of session.viewportIds) tools.addViewport(viewportId, session.renderingEngineId);
      detachTools = attachTools(tools);
      detachMpr = attachMprSession(session);
      useViewerStore.getState().setMprLoad({ status: 'ready' });
    };

    run().catch((error: unknown) => {
      if (cancelled || error instanceof MprCancelled) return;
      logLoadError('[DICOM Desk] Could not build the MPR volume', error);
      const message =
        error instanceof FileUnavailableError || (error instanceof Error && /could not be decoded/.test(error.message))
          ? error.message
          : 'The volume could not be built from these images.';
      useViewerStore.getState().setMprLoad({ status: 'error', message });
    });

    return () => {
      cancelled = true;
      observer.disconnect();
      detachMpr?.();
      detachTools?.();
      tools?.destroy();
      session.destroy();
      if (volumeId) releaseMprVolume(volumeId);
    };
  }, [seriesUID]);

  // Side by side; stacked on portrait phones and tablets, where three columns would be slivers.
  return (
    <div className="relative grid min-h-0 flex-1 grid-cols-3 gap-1 bg-sunken p-1 max-sm:gap-0.5 max-sm:p-0 portrait:max-lg:grid-cols-1 portrait:max-lg:grid-rows-3">
      {MPR_PLANES.map((plane, index) => {
        const color = MPR_PLANE_COLORS[plane];
        const active = index === activePlane;
        return (
          <div
            key={plane}
            role="group"
            aria-label={`${MPR_PLANE_LABELS[plane]} plane${active ? ' (active)' : ''}`}
            data-testid="mpr-pane"
            data-active={active || undefined}
            onPointerDownCapture={() => setActiveMprPlane(index)}
            className="flex min-h-0 min-w-0 overflow-hidden rounded-sm border bg-black max-sm:rounded-none"
            // The frame shows the plane's colour; the active plane at full strength.
            style={{ borderColor: active ? color : `${color}59` }}
          >
            <div className="relative min-w-0 flex-1 overflow-hidden">
              {/* Cornerstone owns this element's children; React renders nothing inside it. */}
              <div
                ref={(element) => {
                  elements.current[index] = element;
                }}
                className="absolute inset-0"
                data-testid={`mpr-viewport-${plane}`}
                onContextMenu={(event) => event.preventDefault()}
                onMouseDown={(event) => {
                  if (event.button === 1) event.preventDefault();
                }}
              />
              <MprOverlay plane={index} />
              <TouchLoupe />
            </div>
            <MprScrollbar plane={index} />
          </div>
        );
      })}
      <MprStatus />
    </div>
  );
}
