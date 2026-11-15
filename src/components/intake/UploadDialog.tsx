'use client';

import { CloudUpload, ShieldCheck, X } from 'lucide-react';
import { useEffect, useRef, useState, type DragEvent } from 'react';
import { IconButton } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { readDrop } from '@/lib/sources/fsAccess';
import { importFiles, type ImportOptions } from '@/services/intakeService';
import { useViewerStore } from '@/store/viewerStore';
import type { IntakeFile } from '@/types/intake';
import { FileChoosers } from './FileChoosers';

const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer.types).includes('Files');

/**
 * The single way in for local files: drop DICOM files, folders or ZIP
 * archives on it, or pick them with the browser's own chooser. Uses the
 * native <dialog>, so focus trapping and Esc come for free.
 */
export function UploadDialog() {
  const open = useViewerStore((s) => s.isUploadDialogOpen);
  const setOpen = useViewerStore((s) => s.setUploadDialogOpen);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const dragDepth = useRef(0);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const close = () => {
    dragDepth.current = 0;
    setIsDragging(false);
    setOpen(false);
  };

  const start = (files: IntakeFile[], options?: ImportOptions) => {
    if (files.length === 0) return;
    close();
    void importFiles(files, options);
  };

  // The whole dialog, backdrop included, takes drops while it is open. The
  // events stop here so the window-wide drop target does not handle them too.
  const dragHandlers = {
    onDragEnter: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      dragDepth.current++;
      setIsDragging(true);
    },
    onDragOver: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = 'copy';
    },
    onDragLeave: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.stopPropagation();
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setIsDragging(false);
    },
    onDrop: (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      event.stopPropagation();
      dragDepth.current = 0;
      setIsDragging(false);
      // Read the DataTransfer synchronously, before the event ends.
      void readDrop(event.dataTransfer).then(({ files, roots, name }) => start(files, { roots, name }));
    },
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="upload-title"
      aria-describedby="upload-description"
      onClose={close}
      onClick={(event) => {
        // A click on the backdrop targets the dialog element itself.
        if (event.target === event.currentTarget) close();
      }}
      {...dragHandlers}
      className="m-auto w-[min(36rem,94vw)] flex-col overflow-hidden rounded-xl border border-line bg-panel p-0 text-fg shadow-2xl backdrop:bg-black/65 open:flex"
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-line pr-2 pl-5">
        <h2 id="upload-title" className="text-sm font-semibold">
          Upload DICOM
        </h2>
        <IconButton icon={X} label="Close upload" onClick={close} />
      </div>

      <div className="p-5">
        <div
          data-testid="upload-drop-zone"
          className={cn(
            'flex flex-col items-center rounded-lg border-2 border-dashed px-6 py-9 text-center transition-colors',
            isDragging ? 'border-accent bg-accent-soft' : 'border-line-strong bg-sunken/60',
          )}
        >
          <CloudUpload
            aria-hidden
            className={cn('size-10 transition-colors', isDragging ? 'text-accent' : 'text-fg-muted')}
            strokeWidth={1.5}
          />
          <p className="mt-3 text-[15px] font-medium">
            {isDragging ? 'Drop to open' : 'Drag and drop DICOM files, a folder or a ZIP archive'}
          </p>
          <p id="upload-description" className="mt-1 text-xs text-fg-muted">
            Folders are searched recursively and ZIP archives are unpacked.
          </p>

          <div className="mt-5 flex w-full items-center gap-3 text-[11px] tracking-wide text-fg-faint uppercase">
            <span className="h-px flex-1 bg-line" />
            or choose
            <span className="h-px flex-1 bg-line" />
          </div>

          <div className="mt-4">
            <FileChoosers onFiles={start} />
          </div>
        </div>

        <p className="mt-4 text-xs leading-relaxed text-fg-muted">
          <ShieldCheck aria-hidden className="mr-1.5 inline size-4 align-[-3px] text-ok" strokeWidth={1.75} />
          Files are read locally in your browser and are never uploaded to a server.
        </p>
      </div>
    </dialog>
  );
}
