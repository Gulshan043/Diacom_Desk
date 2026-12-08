'use client';

import { Layers, PanelLeftClose, Ruler, Star } from 'lucide-react';
import { memo, useCallback, useMemo } from 'react';
import { EngineStatusBadge } from '@/components/app/EngineStatusBadge';
import { IconButton } from '@/components/ui/Button';
import { useSeriesLoadProgress } from '@/hooks/useSeriesLoadProgress';
import { cn } from '@/lib/cn';
import { formatDicomDateShort } from '@/lib/dicom/format';
import { SERIES_DRAG_TYPE, paneColor } from '@/lib/layout';
import { plural } from '@/lib/path';
import { selectOpenStudy, useViewerStore } from '@/store/viewerStore';
import type { DicomSeries, DicomStudy } from '@/types/dicom';
import { SeriesThumbnail } from './SeriesThumbnail';

/**
 * The series panel's width (160 px). The toolbar's logo section above it uses
 * the same width, so the tools start where the image does.
 */
export const SERIES_PANEL_WIDTH = 'w-40';

/** Accessible name of a series card; the browser tests find series by it. */
export function seriesCardLabel(series: DicomSeries): string {
  return [
    series.seriesDescription ?? 'Untitled series',
    series.seriesNumber !== null && `series ${series.seriesNumber}`,
    series.modality,
    plural(series.instanceIds.length, 'image'),
  ]
    .filter(Boolean)
    .join(', ');
}

/** Images of the displayed series still being decoded in the background. */
function LoadingBar({ settled, total }: { settled: number; total: number }) {
  return (
    <div className="absolute inset-x-1.5 bottom-1.5 flex flex-col gap-1">
      <span className="flex w-fit items-center gap-1 rounded-full bg-black/70 px-1.5 py-px text-[10px] text-fg">
        <span aria-hidden className="size-1.5 animate-pulse rounded-full bg-accent" />
        Loading
      </span>
      <span className="h-1 overflow-hidden rounded-full bg-white/15">
        <span className="block h-full rounded-full bg-accent" style={{ width: `${(settled / total) * 100}%` }} />
      </span>
    </div>
  );
}

const SeriesCard = memo(function SeriesCard({
  series,
  pane,
  selected,
  measurementCount,
  onSelect,
}: {
  series: DicomSeries;
  /** The first pane showing this series, if any; the card takes its colour. */
  pane: number | null;
  /** Shown in the active pane. */
  selected: boolean;
  measurementCount: number;
  onSelect: (seriesInstanceUID: string) => void;
}) {
  const progress = useSeriesLoadProgress(series);
  const settled = progress.loaded + progress.failed;
  // Only displayed series are prefetched, so only they are ever "loading".
  const isLoading = pane !== null && settled < progress.total;

  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        aria-label={seriesCardLabel(series)}
        title={series.seriesDescription ?? undefined}
        onClick={() => onSelect(series.seriesInstanceUID)}
        // Drag onto a viewport to show the series there.
        draggable
        onDragStart={(event) => {
          event.dataTransfer.setData(SERIES_DRAG_TYPE, series.seriesInstanceUID);
          event.dataTransfer.effectAllowed = 'copy';
        }}
        className={cn(
          'flex w-full flex-col gap-1.5 rounded-md border-2 p-1.5 text-left transition-colors',
          'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
          pane !== null ? 'bg-raised' : 'border-line bg-raised/50 hover:border-line-strong hover:bg-raised',
        )}
        style={pane !== null ? { borderColor: paneColor(pane) } : undefined}
      >
        <span className="px-0.5">
          <span className="block truncate text-[13px] leading-5 font-semibold text-fg">
            {series.seriesDescription ?? 'Untitled series'}
          </span>
          <span className="flex items-center gap-2 text-[11px] text-fg-muted tabular-nums">
            {series.modality && <span className="text-xs font-semibold text-accent">{series.modality}</span>}
            {series.seriesNumber !== null && <span>S:{series.seriesNumber}</span>}
            <span className="flex items-center gap-0.5" title="Images loaded / images in the series">
              <Layers aria-hidden className="size-3" strokeWidth={1.75} />
              {progress.loaded}/{progress.total}
            </span>
            {measurementCount > 0 && (
              <span className="flex items-center gap-0.5" title="Measurements in this series">
                <Ruler aria-hidden className="size-3" strokeWidth={1.75} />
                {measurementCount}
              </span>
            )}
          </span>
        </span>
        <span className="relative block">
          <SeriesThumbnail series={series} />
          {isLoading && <LoadingBar settled={settled} total={progress.total} />}
        </span>
      </button>
    </li>
  );
});

function StudyHeader({ study }: { study: DicomStudy }) {
  const imageCount = study.series.reduce((n, s) => n + s.instanceIds.length, 0);
  return (
    <div className="border-b border-line px-3 py-2.5">
      <p className="truncate text-sm leading-5 font-semibold text-fg" title={study.studyDescription ?? undefined}>
        {study.studyDescription ?? 'Untitled study'}
      </p>
      <p className="mt-0.5 flex items-center gap-2 text-[11px] text-fg-muted tabular-nums">
        <span className="text-xs font-semibold text-accent">{study.modalities.join('/') || '—'}</span>
        {study.studyDate && <span>{formatDicomDateShort(study.studyDate)}</span>}
        <span title={plural(imageCount, 'image')}>{imageCount}</span>
      </p>
    </div>
  );
}

/**
 * Left column of the viewer, below the toolbar: the logo, the open study, its measurement count,
 * its key images (a dialog) and its series as cards with previews and live loading progress. Other
 * loaded studies are opened from the study list.
 */
export function SeriesPanel() {
  const study = useViewerStore(selectOpenStudy);
  const panes = useViewerStore((s) => s.panes);
  const measurements = useViewerStore((s) => s.measurements);
  const instances = useViewerStore((s) => s.instances);
  const otherStudies = useViewerStore((s) => s.studies.length - 1);
  const selectedSeriesUID = useViewerStore((s) => s.selectedSeriesUID);
  const selectSeries = useViewerStore((s) => s.selectSeries);
  const setOpen = useViewerStore((s) => s.setSeriesPanelOpen);
  const setMetadataPanelOpen = useViewerStore((s) => s.setMetadataPanelOpen);
  const setKeyImagesOpen = useViewerStore((s) => s.setKeyImagesOpen);
  const studyKeyImages = useViewerStore((s) => (study ? (s.keyImages[study.studyInstanceUID]?.length ?? 0) : 0));
  const showStudyList = useViewerStore((s) => s.showStudyList);

  // On small screens the panel overlays the image: close it once a series is chosen.
  const onSelect = useCallback(
    (seriesInstanceUID: string) => {
      selectSeries(seriesInstanceUID);
      if (window.matchMedia('(max-width: 1023px)').matches) setOpen(false);
    },
    [selectSeries, setOpen],
  );

  // Each series' first pane, so its card can take that pane's colour.
  const paneBySeries = useMemo(() => {
    const map = new Map<string, number>();
    panes.forEach((pane, index) => {
      if (pane.seriesUID && !map.has(pane.seriesUID)) map.set(pane.seriesUID, index);
    });
    return map;
  }, [panes]);

  const countBySeries = new Map<string, number>();
  for (const measurement of measurements) {
    const seriesUID = measurement.instanceId ? instances[measurement.instanceId]?.metadata.seriesInstanceUID : undefined;
    if (seriesUID) countBySeries.set(seriesUID, (countBySeries.get(seriesUID) ?? 0) + 1);
  }
  const studyMeasurements = study?.series.reduce((n, s) => n + (countBySeries.get(s.seriesInstanceUID) ?? 0), 0) ?? 0;

  return (
    <aside
      aria-label="Studies and series"
      className={cn(
        'flex h-full shrink-0 flex-col border-r border-line bg-panel max-lg:shadow-2xl max-lg:shadow-black/60',
        SERIES_PANEL_WIDTH,
      )}
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-line pr-2 pl-3">
        {/* The logo is in the toolbar. */}
        <h2 className="text-[13px] font-semibold text-fg-muted">Series</h2>
        <IconButton icon={PanelLeftClose} label="Hide series panel" onClick={() => setOpen(false)} />
      </div>
      {study && <StudyHeader study={study} />}
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        <button
          type="button"
          onClick={() => setMetadataPanelOpen(true)}
          aria-label={`Measurements in this study: ${studyMeasurements}. Show the metadata panel`}
          className="mb-2 flex w-full items-center rounded-md border border-accent/40 px-2.5 py-2 text-left text-[13px] text-fg hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent"
        >
          Measurements: <span className="pl-1 tabular-nums">{studyMeasurements}</span>
        </button>
        <button
          type="button"
          onClick={() => setKeyImagesOpen(true)}
          aria-label={`Key images of this study: ${studyKeyImages}. Show them`}
          className="mb-2 flex w-full items-center gap-2 rounded-md border border-accent/40 px-2.5 py-2 text-left text-[13px] text-fg hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent"
        >
          <Star aria-hidden className="size-3.5 text-accent" strokeWidth={2} />
          <span>
            Key images: <span className="pl-0.5 tabular-nums">{studyKeyImages}</span>
          </span>
        </button>
        {study && (
          <ul aria-label="Series" className="space-y-2">
            {study.series.map((series) => (
              <SeriesCard
                key={series.seriesInstanceUID}
                series={series}
                pane={paneBySeries.get(series.seriesInstanceUID) ?? null}
                selected={series.seriesInstanceUID === selectedSeriesUID}
                measurementCount={countBySeries.get(series.seriesInstanceUID) ?? 0}
                onSelect={onSelect}
              />
            ))}
          </ul>
        )}
      </div>
      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-line px-3 py-2">
        {otherStudies > 0 ? (
          <button
            type="button"
            onClick={showStudyList}
            className="truncate rounded text-[11px] text-fg-muted underline-offset-2 hover:text-fg hover:underline focus-visible:outline-2 focus-visible:outline-accent"
          >
            {plural(otherStudies, 'more study', 'more studies')}
          </button>
        ) : (
          <span />
        )}
        <EngineStatusBadge compact />
      </div>
    </aside>
  );
}
