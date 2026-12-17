'use client';

import { HardDrive, LoaderCircle, Search, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { FileChoosers } from '@/components/intake/FileChoosers';
import { plural } from '@/lib/path';
import {
  DEFAULT_STUDY_SORT,
  buildStudyRows,
  filterStudyRows,
  sortStudyRows,
  type StudySort,
  type StudySortKey,
} from '@/lib/studyList';
import { isLibrarySupported } from '@/lib/library/libraryDb';
import { supportsFileSystemAccess } from '@/lib/sources/fsAccess';
import { importFiles, removeStudy } from '@/services/intakeService';
import { setRememberStudies } from '@/services/libraryService';
import { useAuthStore } from '@/store/authStore';
import { useViewerStore } from '@/store/viewerStore';
import { StudyTable } from './StudyTable';

function AddStudies() {
  const isImporting = useViewerStore((s) => s.intake.status === 'running');
  return (
    <section
      aria-labelledby="add-studies-title"
      className="mt-6 rounded-xl border border-dashed border-line-strong bg-panel/60 px-5 py-6 text-center sm:px-8"
    >
      <h2 id="add-studies-title" className="text-sm font-semibold">
        Add studies
      </h2>
      <p className="mx-auto mt-1.5 max-w-lg text-[13px] leading-relaxed text-fg-muted">
        Add DICOM files, a whole folder or a ZIP archive, or drop them anywhere in this window.
      </p>
      <div className="mt-4">
        <FileChoosers disabled={isImporting} onFiles={(files, options) => void importFiles(files, options)} />
      </div>
      <p className="mt-5 text-xs leading-relaxed text-fg-muted">
        <ShieldCheck aria-hidden className="mr-1.5 inline size-4 align-[-3px] text-ok" strokeWidth={1.75} />
        Files are read locally in your browser and are never uploaded to a server.
      </p>
      <RememberStudies />
    </section>
  );
}

/**
 * "Remember studies on this device": keeps the study list (metadata and where
 * the files are, never the images) in this browser across reloads. Shown to
 * signed-in users only. Turning it off forgets what was saved; the open
 * studies stay open.
 */
const noSubscribe = () => () => undefined;

function RememberStudies() {
  const remember = useViewerStore((s) => s.rememberStudies);
  const signedIn = useAuthStore((s) => s.status === 'signedIn');
  // Browser capabilities are unknown while prerendering: render on the client only.
  const isClient = useSyncExternalStore(noSubscribe, () => true, () => false);
  // Remembering is for signed-in users: each keeps their own list.
  if (!isClient || !signedIn || !isLibrarySupported()) return null;
  const description = remember
    ? supportsFileSystemAccess()
      ? 'The study list, patient names included, stays in this browser. After a reload, images are read from your original files; nothing is copied.'
      : 'The study list, patient names included, stays in this browser. After a reload, you will be asked to choose the files again.'
    : 'Nothing is kept: the study list is cleared when the page reloads.';

  return (
    <label className="group mx-auto mt-4 flex max-w-xl cursor-pointer items-center gap-3 rounded-lg border border-line bg-raised/50 px-4 py-3 text-left transition-colors hover:border-line-strong hover:bg-raised">
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-md bg-hover text-fg-faint transition-colors group-has-[input:checked]:bg-accent-soft group-has-[input:checked]:text-accent max-sm:hidden"
      >
        <HardDrive className="size-4.5" strokeWidth={1.75} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-medium text-fg">Remember studies on this device</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-fg-muted">{description}</span>
      </span>
      {/* The checkbox lies, invisible, over the switch it draws: it carries state, focus, keyboard and clicks. */}
      <span className="relative inline-flex shrink-0">
        <input
          type="checkbox"
          role="switch"
          checked={remember}
          onChange={(event) => void setRememberStudies(event.currentTarget.checked)}
          className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0"
        />
        <span
          aria-hidden
          className="relative h-5 w-9 rounded-full bg-line-strong transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
        >
          <span className="absolute top-0.5 left-0.5 size-4 rounded-full bg-fg-muted shadow-sm transition-[translate,background-color] group-has-[input:checked]:translate-x-4 group-has-[input:checked]:bg-white" />
        </span>
      </span>
    </label>
  );
}

/** Home screen: every study the user has loaded, and ways to add more. */
export function StudyListView() {
  const studies = useViewerStore((s) => s.studies);
  const issueCount = useViewerStore((s) => s.issues.length);
  const openStudy = useViewerStore((s) => s.openStudy);
  const isImporting = useViewerStore((s) => s.intake.status === 'running');
  const setImportReportOpen = useViewerStore((s) => s.setImportReportOpen);
  const isRestoring = useViewerStore((s) => s.isRestoringLibrary);
  // The studies with a report draft, as a string so saving a draft as it is typed does not redraw the list.
  const draftKeys = useViewerStore((s) => Object.keys(s.reports).join('\n'));
  const drafts = useMemo(() => new Set(draftKeys ? draftKeys.split('\n') : []), [draftKeys]);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<StudySort>(DEFAULT_STUDY_SORT);

  const allRows = useMemo(() => buildStudyRows(studies), [studies]);
  const rows = useMemo(() => sortStudyRows(filterStudyRows(allRows, query), sort), [allRows, query, sort]);

  const onSort = (key: StudySortKey) =>
    setSort((current) =>
      current.key === key
        ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: key === 'studyDate' ? 'desc' : 'asc' },
    );

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Study list</h1>
            <p className="mt-0.5 text-[13px] text-fg-muted">
              {allRows.length > 0
                ? plural(allRows.length, 'study', 'studies')
                : isRestoring
                  ? 'Loading your studies…'
                  : 'No studies loaded yet'}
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
          drafts={drafts}
          sort={sort}
          onSort={onSort}
          onOpen={(row) => openStudy(row.studyInstanceUID)}
          onRemove={(row) => removeStudy(row.studyInstanceUID)}
          removeDisabled={isImporting}
          emptyMessage={
            allRows.length > 0 ? (
              `No studies match "${query}".`
            ) : isRestoring ? (
              // Not "no studies" while the saved list is still being read: that reads as if it were lost.
              <span role="status" className="inline-flex items-center gap-2">
                <LoaderCircle aria-hidden className="size-4 animate-spin text-accent motion-reduce:animate-none" />
                Loading your saved studies…
              </span>
            ) : (
              'No studies yet. Choose DICOM files, a folder or a ZIP archive below.'
            )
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
