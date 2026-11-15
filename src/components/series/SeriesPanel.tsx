'use client';

import { PanelLeftClose } from 'lucide-react';
import { memo, useCallback } from 'react';
import { EngineStatusBadge } from '@/components/app/EngineStatusBadge';
import { Logo } from '@/components/app/Logo';
import { IconButton } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { formatDicomDate, formatDicomTime, formatPatientAge, formatPatientSex, formatPersonName } from '@/lib/dicom/format';
import { plural } from '@/lib/path';
import { selectSelectedSeries, useViewerStore } from '@/store/viewerStore';
import type { DicomSeries, DicomStudy } from '@/types/dicom';
import { SeriesThumbnail } from './SeriesThumbnail';

const SeriesItem = memo(function SeriesItem({
  series,
  selected,
  onSelect,
}: {
  series: DicomSeries;
  selected: boolean;
  onSelect: (seriesInstanceUID: string) => void;
}) {
  const meta = [series.seriesNumber !== null && `#${series.seriesNumber}`, series.modality].filter(Boolean).join(' · ');
  return (
    <li>
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(series.seriesInstanceUID)}
        className={cn(
          'group flex w-full flex-col overflow-hidden rounded-md border text-left transition-colors',
          'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
          selected ? 'border-accent bg-accent-soft' : 'border-line bg-sunken hover:border-line-strong',
        )}
      >
        <SeriesThumbnail series={series} />
        <span className="block min-w-0 border-t border-line px-2 py-1.5">
          <span
            className={cn('line-clamp-2 text-xs leading-4 break-words', selected ? 'text-fg' : 'text-fg/90')}
            title={series.seriesDescription ?? undefined}
          >
            {series.seriesDescription ?? 'Untitled series'}
          </span>
          <span className="mt-0.5 flex items-center justify-between gap-1 text-[11px] text-fg-muted tabular-nums">
            {meta && <span className="truncate">{meta}</span>}
            <span className="shrink-0 text-fg-faint">{plural(series.instanceIds.length, 'image')}</span>
          </span>
        </span>
      </button>
    </li>
  );
});

function StudySummary({ study }: { study: DicomStudy }) {
  // Sex and age are per instance; the study's first image speaks for it.
  const first = useViewerStore((s) => {
    const id = study.series[0]?.instanceIds[0];
    return id ? s.instances[id]?.metadata : undefined;
  });
  const demographics = [formatPatientSex(first?.patientSex ?? null), formatPatientAge(first?.patientAge ?? null)]
    .filter(Boolean)
    .join(', ');
  const when = [formatDicomDate(study.studyDate), formatDicomTime(study.studyTime)].filter(Boolean).join(' ');

  return (
    <div className="border-b border-line px-4 py-3">
      <p className="truncate text-sm font-semibold text-fg">{formatPersonName(study.patientName) ?? 'Unknown patient'}</p>
      <div className="mt-1 space-y-0.5 text-[11px] leading-4 text-fg-muted">
        {study.patientID && (
          <p className="truncate">
            <span className="text-fg-faint">ID</span> {study.patientID}
          </p>
        )}
        {demographics && <p className="truncate">{demographics}</p>}
        {when && <p className="truncate">{when}</p>}
      </div>
      <p className="mt-1.5 truncate text-xs text-fg/90">{study.studyDescription ?? 'No study description'}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {study.modalities.map((modality) => (
          <span key={modality} className="rounded bg-raised px-1.5 py-px text-[10px] font-semibold tracking-wide text-fg-muted">
            {modality}
          </span>
        ))}
        <span className="text-[11px] text-fg-faint">{plural(study.series.length, 'series', 'series')}</span>
      </div>
    </div>
  );
}

/**
 * Left column of the viewer: the logo, a summary of the open study and its
 * series as image previews. Other loaded studies are opened from the study list.
 */
export function SeriesPanel() {
  const study = useViewerStore((s) => {
    const series = selectSelectedSeries(s);
    return series ? s.studies.find((st) => st.studyInstanceUID === series.studyInstanceUID) : undefined;
  });
  const otherStudies = useViewerStore((s) => s.studies.length - 1);
  const selectedSeriesUID = useViewerStore((s) => s.selectedSeriesUID);
  const selectSeries = useViewerStore((s) => s.selectSeries);
  const setOpen = useViewerStore((s) => s.setSeriesPanelOpen);
  const showStudyList = useViewerStore((s) => s.showStudyList);

  // On small screens the panel overlays the image: close it once a series is chosen.
  const onSelect = useCallback(
    (seriesInstanceUID: string) => {
      selectSeries(seriesInstanceUID);
      if (window.matchMedia('(max-width: 1023px)').matches) setOpen(false);
    },
    [selectSeries, setOpen],
  );

  return (
    <aside
      aria-label="Studies and series"
      className="flex w-72 shrink-0 flex-col border-r border-line bg-panel max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-20 max-lg:shadow-2xl max-lg:shadow-black/60"
    >
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-line pr-2 pl-4">
        <Logo />
        <IconButton icon={PanelLeftClose} label="Hide series panel" onClick={() => setOpen(false)} />
      </div>
      {study && <StudySummary study={study} />}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pt-3 pb-3">
        <h2 className="mb-2 text-[11px] font-semibold tracking-wider text-fg-muted uppercase">
          Series <span className="pl-1 text-fg-faint tabular-nums">{study?.series.length ?? 0}</span>
        </h2>
        {study && (
          <ul className="grid grid-cols-2 gap-2">
            {study.series.map((series) => (
              <SeriesItem
                key={series.seriesInstanceUID}
                series={series}
                selected={series.seriesInstanceUID === selectedSeriesUID}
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
            {plural(otherStudies, 'other study', 'other studies')} loaded
          </button>
        ) : (
          <span />
        )}
        <EngineStatusBadge />
      </div>
    </aside>
  );
}
