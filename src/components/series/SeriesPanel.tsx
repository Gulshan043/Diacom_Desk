'use client';

import { PanelLeftClose } from 'lucide-react';
import { memo, useCallback } from 'react';
import { IconButton } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { formatDicomDate, formatPersonName } from '@/lib/dicom/format';
import { plural } from '@/lib/path';
import { useViewerStore } from '@/store/viewerStore';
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
          'flex w-full items-center gap-2.5 rounded-md p-1.5 text-left transition-colors',
          'focus-visible:outline-2 focus-visible:outline-accent',
          selected ? 'bg-accent-soft ring-1 ring-accent/40' : 'hover:bg-raised',
        )}
      >
        <SeriesThumbnail series={series} />
        <span className="min-w-0 flex-1">
          <span className={cn('block truncate text-[13px]', selected ? 'text-fg' : 'text-fg/90')}>
            {series.seriesDescription ?? 'Untitled series'}
          </span>
          {meta && <span className="block truncate text-[11px] text-fg-muted">{meta}</span>}
          <span className="block text-[11px] text-fg-faint tabular-nums">
            {plural(series.instanceIds.length, 'image')}
          </span>
        </span>
      </button>
    </li>
  );
});

function StudyGroup({ study }: { study: DicomStudy }) {
  const selectedSeriesUID = useViewerStore((s) => s.selectedSeriesUID);
  const selectSeries = useViewerStore((s) => s.selectSeries);
  const setSeriesPanelOpen = useViewerStore((s) => s.setSeriesPanelOpen);

  // On small screens the panel overlays the image: close it once a series is chosen.
  const onSelect = useCallback(
    (seriesInstanceUID: string) => {
      selectSeries(seriesInstanceUID);
      if (window.matchMedia('(max-width: 1023px)').matches) setSeriesPanelOpen(false);
    },
    [selectSeries, setSeriesPanelOpen],
  );
  const subtitle = [study.patientID, formatDicomDate(study.studyDate)].filter(Boolean).join(' · ');

  return (
    <section aria-label={`Study: ${study.studyDescription ?? 'untitled'}`} className="border-b border-line">
      <div className="px-3 pt-3 pb-2">
        <p className="truncate text-[13px] font-semibold text-fg">
          {formatPersonName(study.patientName) ?? 'Unknown patient'}
        </p>
        {subtitle && <p className="truncate text-[11px] text-fg-muted">{subtitle}</p>}
        <p className="mt-1 truncate text-xs text-fg-muted">{study.studyDescription ?? 'No study description'}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {study.modalities.map((modality) => (
            <span key={modality} className="rounded bg-raised px-1.5 py-px text-[10px] font-semibold tracking-wide text-fg-muted">
              {modality}
            </span>
          ))}
          <span className="text-[11px] text-fg-faint">{plural(study.series.length, 'series', 'series')}</span>
        </div>
      </div>
      <ul className="space-y-0.5 px-1.5 pb-2">
        {study.series.map((series) => (
          <SeriesItem
            key={series.seriesInstanceUID}
            series={series}
            selected={series.seriesInstanceUID === selectedSeriesUID}
            onSelect={onSelect}
          />
        ))}
      </ul>
    </section>
  );
}

export function SeriesPanel() {
  const studies = useViewerStore((s) => s.studies);
  const setOpen = useViewerStore((s) => s.setSeriesPanelOpen);

  return (
    <aside
      aria-label="Studies and series"
      className="flex w-64 shrink-0 flex-col border-r border-line bg-panel max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-20 max-lg:shadow-2xl max-lg:shadow-black/60"
    >
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-line pr-1.5 pl-4">
        <h2 className="text-[11px] font-semibold tracking-wider text-fg-muted uppercase">
          Studies <span className="pl-1 text-fg-faint tabular-nums">{studies.length}</span>
        </h2>
        <IconButton icon={PanelLeftClose} label="Hide series panel" onClick={() => setOpen(false)} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {studies.map((study) => (
          <StudyGroup key={study.studyInstanceUID} study={study} />
        ))}
      </div>
    </aside>
  );
}
