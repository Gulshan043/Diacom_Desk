'use client';

import { memo, useCallback, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { formatDicomDate, formatPersonName } from '@/lib/dicom/format';
import { getTransferSyntaxName } from '@/lib/dicom/transferSyntax';
import { parentFolder } from '@/lib/path';
import { useViewerStore } from '@/store/viewerStore';
import type { DicomInstance } from '@/types/dicom';

const GRID =
  'grid grid-cols-[minmax(11rem,1.5fr)_minmax(9rem,1fr)_minmax(9rem,1fr)_3.5rem_minmax(10rem,1.2fr)_3.5rem_6rem_minmax(11rem,1.2fr)] gap-x-4';

function Cell({ children, title, numeric }: { children: ReactNode; title?: string; numeric?: boolean }) {
  return (
    <span role="cell" title={title} className={cn('truncate', numeric && 'text-right tabular-nums')}>
      {children}
    </span>
  );
}

const Missing = () => <span className="text-fg-faint">—</span>;

const InstanceRow = memo(function InstanceRow({
  instance,
  selected,
  onSelect,
}: {
  instance: DicomInstance;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const m = instance.metadata;
  const folder = parentFolder(instance.relativePath);
  const series = [m.seriesNumber !== null && `#${m.seriesNumber}`, m.seriesDescription].filter(Boolean).join(' ');

  return (
    <div
      role="row"
      tabIndex={0}
      aria-selected={selected}
      data-instance-id={instance.id}
      onClick={() => onSelect(instance.id)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect(instance.id);
        }
      }}
      className={cn(
        GRID,
        'h-8 cursor-default items-center border-b border-line/50 px-4 text-fg-muted outline-none',
        '[contain-intrinsic-size:auto_2rem] [content-visibility:auto]',
        'hover:bg-raised focus-visible:bg-raised',
        selected && 'bg-accent-soft text-fg shadow-[inset_2px_0_0_var(--color-accent)] hover:bg-accent-soft',
      )}
    >
      <Cell title={instance.relativePath ?? instance.fileName}>
        <span className="text-fg">{instance.fileName}</span>
        {folder && <span className="pl-2 text-fg-faint">{folder}</span>}
      </Cell>
      <Cell>{formatPersonName(m.patientName) ?? <Missing />}</Cell>
      <Cell>{m.studyDescription ?? formatDicomDate(m.studyDate) ?? <Missing />}</Cell>
      <Cell>{m.modality ?? <Missing />}</Cell>
      <Cell>{series || <Missing />}</Cell>
      <Cell numeric>{m.instanceNumber ?? <Missing />}</Cell>
      <Cell numeric>
        {m.columns} × {m.rows}
      </Cell>
      <Cell title={m.transferSyntaxUID}>{getTransferSyntaxName(m.transferSyntaxUID)}</Cell>
    </div>
  );
});

const HEADERS = ['File', 'Patient', 'Study', 'Mod.', 'Series', 'Inst.', 'Size', 'Transfer syntax'];

export function InstanceTable() {
  const order = useViewerStore((s) => s.instanceOrder);
  const instances = useViewerStore((s) => s.instances);
  const selectedId = useViewerStore((s) => s.selectedInstanceId);
  const showInstance = useViewerStore((s) => s.showInstance);
  const setImportReportOpen = useViewerStore((s) => s.setImportReportOpen);

  // Clicking (or Enter on) a row opens that image in the viewer.
  const openInstance = useCallback(
    (id: string) => {
      showInstance(id);
      setImportReportOpen(false);
    },
    [showInstance, setImportReportOpen],
  );

  // Arrow keys move focus between rows.
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const row = (event.target as HTMLElement).closest<HTMLElement>('[data-instance-id]');
    const next = event.key === 'ArrowDown' ? row?.nextElementSibling : row?.previousElementSibling;
    if (next instanceof HTMLElement && next.dataset.instanceId) {
      event.preventDefault();
      next.focus();
    }
  };

  return (
    <div role="table" aria-label="Loaded images" aria-rowcount={order.length} className="min-w-[66rem] text-[13px]">
      <div role="rowgroup" className="sticky top-0 z-10 border-b border-line bg-panel">
        <div
          role="row"
          className={cn(GRID, 'h-8 items-center px-4 text-[11px] font-semibold uppercase tracking-wider text-fg-faint')}
        >
          {HEADERS.map((header, i) => (
            <span key={header} role="columnheader" className={cn((i === 5 || i === 6) && 'text-right')}>
              {header}
            </span>
          ))}
        </div>
      </div>
      <div role="rowgroup" onKeyDown={handleKeyDown}>
        {order.map((id) => {
          const instance = instances[id];
          return instance ? (
            <InstanceRow key={id} instance={instance} selected={id === selectedId} onSelect={openInstance} />
          ) : null;
        })}
      </div>
    </div>
  );
}
