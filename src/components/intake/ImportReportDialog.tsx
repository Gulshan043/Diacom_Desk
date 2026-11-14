'use client';

import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { IconButton } from '@/components/ui/Button';
import { useViewerStore } from '@/store/viewerStore';
import { IntakeReport } from './IntakeReport';

/** Modal import report. Uses the native <dialog>: focus trapping and Esc come for free. */
export function ImportReportDialog() {
  const open = useViewerStore((s) => s.isImportReportOpen);
  const setOpen = useViewerStore((s) => s.setImportReportOpen);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="import-report-title"
      onClose={() => setOpen(false)}
      onClick={(event) => {
        // A click on the backdrop targets the dialog element itself.
        if (event.target === event.currentTarget) setOpen(false);
      }}
      className="m-auto h-[min(46rem,90dvh)] w-[min(72rem,94vw)] flex-col overflow-hidden rounded-xl border border-line bg-panel p-0 text-fg shadow-2xl backdrop:bg-black/65 open:flex"
    >
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-line pr-1.5 pl-4">
        <h2 id="import-report-title" className="text-sm font-semibold">
          Import report
        </h2>
        <IconButton icon={X} label="Close import report" onClick={() => setOpen(false)} />
      </div>
      {open && <IntakeReport />}
    </dialog>
  );
}
