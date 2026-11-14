'use client';

import { ArrowDown, ArrowUp, ChevronRight, LoaderCircle } from 'lucide-react';
import type { KeyboardEvent, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { formatDicomDate, formatDicomTime } from '@/lib/dicom/format';
import type { StudyRow, StudySort, StudySortKey } from '@/lib/studyList';

const COLUMNS: { key: StudySortKey; label: string; numeric?: boolean; className?: string }[] = [
  { key: 'patientName', label: 'Patient', className: 'min-w-[11rem]' },
  { key: 'patientID', label: 'Patient ID', className: 'min-w-[7rem]' },
  { key: 'studyDate', label: 'Study date', className: 'min-w-[9rem]' },
  { key: 'modalities', label: 'Modality', className: 'min-w-[6rem]' },
  { key: 'studyDescription', label: 'Description', className: 'min-w-[12rem]' },
  { key: 'accessionNumber', label: 'Accession', className: 'min-w-[7rem]' },
  { key: 'seriesCount', label: 'Series', numeric: true },
  { key: 'imageCount', label: 'Images', numeric: true },
];

const Missing = () => <span className="text-fg-faint">—</span>;

function SortHeader({
  column,
  sort,
  onSort,
}: {
  column: (typeof COLUMNS)[number];
  sort: StudySort;
  onSort: (key: StudySortKey) => void;
}) {
  const active = sort.key === column.key;
  const Arrow = sort.direction === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={cn('px-3 py-0 font-normal', column.className, column.numeric && 'text-right')}
    >
      <button
        type="button"
        onClick={() => onSort(column.key)}
        className={cn(
          'inline-flex h-10 items-center gap-1 text-[11px] font-semibold tracking-wider uppercase transition-colors',
          'focus-visible:outline-2 focus-visible:outline-accent',
          // Numeric columns are right-aligned: keep the label flush with the numbers.
          column.numeric && 'flex-row-reverse',
          active ? 'text-fg' : 'text-fg-faint hover:text-fg-muted',
        )}
      >
        {column.label}
        <Arrow aria-hidden className={cn('size-3', active ? 'opacity-100' : 'opacity-0')} strokeWidth={2.25} />
      </button>
    </th>
  );
}

function Cell({ children, numeric }: { children: ReactNode; numeric?: boolean }) {
  return <td className={cn('px-3 py-2.5 align-middle', numeric && 'text-right tabular-nums')}>{children}</td>;
}

interface StudyTableProps {
  rows: StudyRow[];
  sort: StudySort;
  onSort: (key: StudySortKey) => void;
  onOpen: (row: StudyRow) => void;
  openingKey: string | null;
  emptyMessage: ReactNode;
}

export function StudyTable({ rows, sort, onSort, onOpen, openingKey, emptyMessage }: StudyTableProps) {
  const onKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, row: StudyRow) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onOpen(row);
    }
  };

  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-panel">
      <table className="w-full min-w-[56rem] border-collapse text-left text-[13px]">
        <caption className="sr-only">Studies. Select a row to open the study.</caption>
        <thead className="border-b border-line bg-raised/60">
          <tr>
            {COLUMNS.map((column) => (
              <SortHeader key={column.key} column={column} sort={sort} onSort={onSort} />
            ))}
            <th scope="col" className="w-24 px-3">
              <span className="sr-only">Status</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={COLUMNS.length + 1} className="px-3 py-10 text-center text-fg-muted">
                {emptyMessage}
              </td>
            </tr>
          ) : (
            rows.map((row) => {
              const opening = openingKey === row.key;
              const date = [formatDicomDate(row.studyDate), formatDicomTime(row.studyTime)].filter(Boolean).join(' ');
              return (
                <tr
                  key={row.key}
                  tabIndex={0}
                  aria-label={`Open study: ${row.patientName ?? 'unknown patient'}, ${row.studyDescription ?? 'no description'}`}
                  aria-busy={opening}
                  onClick={() => onOpen(row)}
                  onKeyDown={(event) => onKeyDown(event, row)}
                  className="group cursor-pointer border-b border-line/60 text-fg-muted outline-none last:border-b-0 hover:bg-raised focus-visible:bg-raised focus-visible:shadow-[inset_2px_0_0_var(--color-accent)]"
                >
                  <Cell>
                    <span className="font-medium text-fg">{row.patientName ?? 'Unknown patient'}</span>
                  </Cell>
                  <Cell>{row.patientID ?? <Missing />}</Cell>
                  <Cell>{date ? <span className="tabular-nums">{date}</span> : <Missing />}</Cell>
                  <Cell>
                    {row.modalities.length > 0 ? (
                      <span className="flex flex-wrap gap-1">
                        {row.modalities.map((m) => (
                          <span key={m} className="rounded bg-raised px-1.5 py-px text-[11px] font-semibold text-fg-muted">
                            {m}
                          </span>
                        ))}
                      </span>
                    ) : (
                      <Missing />
                    )}
                  </Cell>
                  <Cell>{row.studyDescription ?? <span className="text-fg-faint">No description</span>}</Cell>
                  <Cell>{row.accessionNumber ?? <Missing />}</Cell>
                  <Cell numeric>{row.seriesCount}</Cell>
                  <Cell numeric>{row.imageCount}</Cell>
                  <Cell>
                    <span className="flex items-center justify-end gap-2">
                      {row.kind === 'sample' && (
                        <span className="rounded-full border border-accent/40 bg-accent-soft px-2 py-px text-[11px] font-medium text-accent">
                          Sample
                        </span>
                      )}
                      {opening ? (
                        <LoaderCircle aria-label="Opening" className="size-4 animate-spin text-accent" />
                      ) : (
                        <ChevronRight
                          aria-hidden
                          className="size-4 text-fg-faint transition-transform group-hover:translate-x-0.5 group-hover:text-fg"
                        />
                      )}
                    </span>
                  </Cell>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
