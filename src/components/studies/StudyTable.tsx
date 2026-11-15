'use client';

import { ArrowDown, ArrowUp, ChevronRight, Trash2 } from 'lucide-react';
import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { IconButton } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { formatDicomDate, formatDicomDateShort, formatDicomTime, formatDicomTimeShort } from '@/lib/dicom/format';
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

/** Study date over its time ("07-Nov-2026" / "15:42"); the full value, seconds included, on hover. */
function StudyDate({ row }: { row: StudyRow }) {
  const date = formatDicomDateShort(row.studyDate);
  if (!date) return <Missing />;
  const isoDate = formatDicomDate(row.studyDate);
  const fullTime = formatDicomTime(row.studyTime);
  const iso = isoDate && /^\d{4}-\d{2}-\d{2}$/.test(isoDate) ? isoDate : undefined;
  const isoTime = fullTime && /^\d{2}:\d{2}(:\d{2})?$/.test(fullTime) ? fullTime : undefined;
  const time = formatDicomTimeShort(row.studyTime);
  return (
    <time
      dateTime={iso && (isoTime ? `${iso}T${isoTime}` : iso)}
      title={[isoDate, fullTime].filter(Boolean).join(' ')}
      className="block whitespace-nowrap tabular-nums"
    >
      <span className="block text-fg">{date}</span>{' '}
      {time && <span className="mt-0.5 block text-xs text-fg-faint">{time}</span>}
    </time>
  );
}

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
  /** Removes a study from the list, after an in-row confirmation. */
  onRemove: (row: StudyRow) => void;
  /** Removing is unavailable while files are being imported. */
  removeDisabled?: boolean;
  emptyMessage: ReactNode;
}

const describe = (row: StudyRow) =>
  `${row.patientName ?? 'unknown patient'}, ${row.studyDescription ?? 'no description'}`;

/** Asks before removing: the files must be loaded again to bring the study back. */
function RemoveConfirm({ row, onConfirm, onCancel }: { row: StudyRow; onConfirm: () => void; onCancel: () => void }) {
  return (
    <div
      role="group"
      aria-label={`Remove study ${describe(row)}?`}
      className="flex items-center justify-end gap-1.5"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onCancel();
      }}
    >
      <button
        type="button"
        onClick={onConfirm}
        className="h-7 rounded-md bg-danger px-2.5 text-xs font-medium whitespace-nowrap text-black hover:bg-danger/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger"
      >
        Remove
      </button>
      <button
        type="button"
        // Focus lands on Cancel so Enter or Space cannot remove by accident.
        autoFocus
        onClick={onCancel}
        className="h-7 rounded-md px-2 text-xs font-medium text-fg-muted hover:bg-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
      >
        Cancel
      </button>
    </div>
  );
}

export function StudyTable({ rows, sort, onSort, onOpen, onRemove, removeDisabled, emptyMessage }: StudyTableProps) {
  const [confirmKey, setConfirmKey] = useState<string | null>(null);

  const onKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, row: StudyRow) => {
    // Keys pressed on the row's buttons are theirs, not the row's.
    if (event.target !== event.currentTarget) return;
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
            <th scope="col" className="w-36 px-3">
              <span className="sr-only">Actions</span>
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
              return (
                <tr
                  key={row.key}
                  tabIndex={0}
                  aria-label={`Open study: ${describe(row)}`}
                  onClick={() => onOpen(row)}
                  onKeyDown={(event) => onKeyDown(event, row)}
                  className="group cursor-pointer border-b border-line/60 text-fg-muted outline-none last:border-b-0 hover:bg-raised focus-visible:bg-raised focus-visible:shadow-[inset_2px_0_0_var(--color-accent)]"
                >
                  <Cell>
                    <span className="font-medium text-fg">{row.patientName ?? 'Unknown patient'}</span>
                  </Cell>
                  <Cell>{row.patientID ?? <Missing />}</Cell>
                  <Cell>
                    <StudyDate row={row} />
                  </Cell>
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
                  {/* The actions keep their clicks: a click here never opens the study. */}
                  <td className="px-3 py-1.5 align-middle" onClick={(event) => event.stopPropagation()}>
                    {confirmKey === row.key ? (
                      <RemoveConfirm
                        row={row}
                        onConfirm={() => {
                          setConfirmKey(null);
                          onRemove(row);
                        }}
                        onCancel={() => setConfirmKey(null)}
                      />
                    ) : (
                      <div className="flex items-center justify-end gap-1">
                        <IconButton
                          icon={Trash2}
                          label={`Remove study ${describe(row)}`}
                          disabled={removeDisabled}
                          onClick={() => setConfirmKey(row.key)}
                          className="text-fg-faint hover:bg-danger/10 hover:text-danger focus-visible:text-danger"
                        />
                        <ChevronRight
                          aria-hidden
                          className="size-4 cursor-pointer text-fg-faint transition-transform group-hover:translate-x-0.5 group-hover:text-fg"
                          onClick={() => onOpen(row)}
                        />
                      </div>
                    )}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}
