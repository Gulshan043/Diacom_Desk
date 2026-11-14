'use client';

import { FolderOpen, Search, ShieldCheck, TriangleAlert, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { plural } from '@/lib/path';
import {
  DEFAULT_STUDY_SORT,
  buildStudyRows,
  filterStudyRows,
  sortStudyRows,
  type StudyRow,
  type StudySort,
  type StudySortKey,
} from '@/lib/studyList';
import { chooseAndImport } from '@/services/intakeService';
import { openSample } from '@/services/sampleService';
import { useViewerStore } from '@/store/viewerStore';
import { StudyTable } from './StudyTable';

function AddStudies() {
  return (
    <section
      aria-labelledby="add-studies-title"
      className="mt-6 rounded-xl border border-dashed border-line-strong bg-panel/60 px-5 py-6 text-center sm:px-8"
    >
      <h2 id="add-studies-title" className="text-sm font-semibold">
        Add studies
      </h2>
      <p className="mx-auto mt-1.5 max-w-lg text-[13px] leading-relaxed text-fg-muted">
        Choose DICOM files or a whole folder, or drop them anywhere in this window.
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <Button variant="primary" icon={Upload} onClick={() => void chooseAndImport()}>
          Upload DICOM
        </Button>
        <Button icon={FolderOpen} onClick={() => void chooseAndImport({ directory: true })}>
          Upload folder
        </Button>
      </div>
      <p className="mt-5 text-xs leading-relaxed text-fg-muted">
        <ShieldCheck aria-hidden className="mr-1.5 inline size-4 align-[-3px] text-ok" strokeWidth={1.75} />
        Files are read locally in your browser and are never uploaded to a server.
      </p>
    </section>
  );
}

/** Home screen: every loaded study plus the built-in samples, and ways to add more. */
export function StudyListView() {
  const studies = useViewerStore((s) => s.studies);
  const samples = useViewerStore((s) => s.sampleCatalog);
  const issueCount = useViewerStore((s) => s.issues.length);
  const openStudy = useViewerStore((s) => s.openStudy);
  const setImportReportOpen = useViewerStore((s) => s.setImportReportOpen);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<StudySort>(DEFAULT_STUDY_SORT);
  const [openingKey, setOpeningKey] = useState<string | null>(null);

  const allRows = useMemo(() => buildStudyRows(studies, samples), [studies, samples]);
  const rows = useMemo(() => sortStudyRows(filterStudyRows(allRows, query), sort), [allRows, query, sort]);

  const onSort = (key: StudySortKey) =>
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: key === 'studyDate' ? 'desc' : 'asc' },
    );

  const onOpen = (row: StudyRow) => {
    if (openingKey) return;
    if (row.kind === 'loaded') {
      openStudy(row.studyInstanceUID);
      return;
    }
    const sample = samples.find((s) => s.id === row.sampleId);
    if (!sample) return;
    setOpeningKey(row.key);
    void openSample(sample).finally(() => setOpeningKey(null));
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Study list</h1>
            <p className="mt-0.5 text-[13px] text-fg-muted">
              {plural(allRows.length, 'study', 'studies')}
              {samples.length > 0 && studies.length === 0 && ' · open the sample, or add your own below'}
            </p>
          </div>
          <label className="relative block w-full sm:w-72">
            <span className="sr-only">Search studies</span>
            <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-faint" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search patient, ID, description…"
              className="h-9 w-full rounded-md border border-line-strong bg-panel pr-3 pl-9 text-[13px] text-fg placeholder:text-fg-faint focus:border-accent focus:outline-none"
            />
          </label>
        </div>

        {issueCount > 0 && (
          <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-warn/30 bg-warn/5 px-4 py-2.5 text-[13px]">
            <TriangleAlert aria-hidden className="size-4 shrink-0 text-warn" strokeWidth={1.75} />
            <span className="text-fg-muted">{plural(issueCount, 'file')} could not be loaded.</span>
            <button
              type="button"
              onClick={() => setImportReportOpen(true)}
              className="font-medium text-accent hover:text-accent-strong focus-visible:outline-2 focus-visible:outline-accent"
            >
              View import report
            </button>
          </div>
        )}

        <StudyTable
          rows={rows}
          sort={sort}
          onSort={onSort}
          onOpen={onOpen}
          openingKey={openingKey}
          emptyMessage={
            allRows.length === 0
              ? 'No studies yet. Add DICOM files or a folder below.'
              : `No studies match "${query}".`
          }
        />

        <AddStudies />

        <p className="mt-6 text-center text-[11px] leading-relaxed text-fg-faint">
          Works best with single-frame CT and MR series in DICOM P10 format.
          <br />
          Educational project. Not a medical device and not for diagnostic use.
        </p>
      </div>
    </div>
  );
}
