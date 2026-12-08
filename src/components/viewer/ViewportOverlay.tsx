'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import {
  formatDicomDate,
  formatDicomTime,
  formatNumber,
  formatPatientAge,
  formatPatientSex,
  formatPersonName,
} from '@/lib/dicom/format';
import { orientationLabels } from '@/lib/dicom/orientation';
import { describeTransform, isIdentity } from '@/lib/viewTransform';
import { selectPaneSeries, useViewerStore } from '@/store/viewerStore';

/*
 * Workstation-style overlay text: white regular-weight sans with a dark halo so
 * it reads over bright anatomy. Scales with the pane's width (the root is a
 * size container), so small panes in a multi-pane layout stay uncluttered.
 */
const text =
  'font-sans text-[13px] leading-[1.35] font-normal text-white tabular-nums ' +
  '[text-shadow:0_1px_2px_rgb(0_0_0/0.95),0_0_3px_rgb(0_0_0/0.8)] ' +
  '@max-[44rem]:text-[12px] @max-[30rem]:text-[10px]';

function Corner({ className, children }: { className: string; children: ReactNode }) {
  return <div className={cn('absolute flex max-w-[45%] flex-col', text, className)}>{children}</div>;
}

function Line({ children }: { children: ReactNode }) {
  return <span className="truncate">{children}</span>;
}

/** Text overlays drawn over a pane: demographics, slice information, orientation. */
export function ViewportOverlay({ pane }: { pane: number }) {
  const series = useViewerStore((s) => selectPaneSeries(s, pane));
  const instance = useViewerStore((s) => {
    const id = s.panes[pane]?.instanceId;
    return id ? s.instances[id] : undefined;
  });
  const index = useViewerStore((s) => s.panes[pane]?.imageIndex ?? 0);
  const viewport = useViewerStore((s) => s.panes[pane]?.viewport);
  if (!series || !instance || viewport?.status !== 'ready') return null;

  const m = instance.metadata;
  const { windowLevel: wl, zoom, inverted, transform, screenOrientation } = viewport.view;
  // The edges' patient directions follow rotation and flips (read from the camera).
  // Without the camera's view of them, labels are only shown for an untransformed image.
  const labels = m.imageOrientationPatient
    ? orientationLabels(screenOrientation ?? (isIdentity(transform) ? m.imageOrientationPatient : null))
    : null;
  const transformText = describeTransform(transform);
  const studyDateTime = [formatDicomDate(m.studyDate), formatDicomTime(m.studyTime)].filter(Boolean).join(' ');
  const location = m.sliceLocation ?? null;
  const demographics = [formatPatientSex(m.patientSex), formatPatientAge(m.patientAge)].filter(Boolean).join(' · ');

  return (
    <div aria-hidden data-testid="viewport-overlay" className="@container pointer-events-none absolute inset-0 select-none">
      <Corner className="top-2 left-3">
        <Line>{formatPersonName(m.patientName) ?? 'Unknown patient'}</Line>
        {m.patientID && <Line>ID {m.patientID}</Line>}
        {demographics && <Line>{demographics}</Line>}
        {studyDateTime && <Line>{studyDateTime}</Line>}
      </Corner>

      <Corner className="top-2 right-3 items-end text-right">
        <Line>{series.seriesDescription ?? 'Untitled series'}</Line>
        <Line>
          {[series.modality, series.seriesNumber !== null && `Se ${series.seriesNumber}`].filter(Boolean).join(' · ')}
        </Line>
        {m.studyDescription && <Line>{m.studyDescription}</Line>}
        {m.protocolName && m.protocolName !== m.studyDescription && <Line>{m.protocolName}</Line>}
      </Corner>

      <Corner className="bottom-2 left-3">
        <Line>
          Im {index + 1} / {series.instanceIds.length}
          {m.instanceNumber !== null && m.instanceNumber !== index + 1 && ` (#${m.instanceNumber})`}
        </Line>
        {location !== null && <Line>Loc {formatNumber(location, 2)} mm</Line>}
        {m.sliceThickness !== null && <Line>Thk {formatNumber(m.sliceThickness, 2)} mm</Line>}
        {m.kvp !== null && <Line>{formatNumber(m.kvp, 1)} kVp</Line>}
      </Corner>

      {/* Above the Key image star in the corner (KeyImageMenu). */}
      <Corner className="right-3 bottom-10 items-end text-right">
        {wl && (
          <Line>
            W {Math.round(wl.windowWidth)} L {Math.round(wl.windowCenter)}
            {inverted && ' · INV'}
          </Line>
        )}
        <Line>Zoom {Math.round(zoom * 100)}%</Line>
        {transformText && <Line>{transformText}</Line>}
        <Line>
          {m.columns} × {m.rows}
        </Line>
        {m.pixelSpacing && (
          <Line>
            {formatNumber(m.pixelSpacing[1])} × {formatNumber(m.pixelSpacing[0])} mm/px
          </Line>
        )}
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
