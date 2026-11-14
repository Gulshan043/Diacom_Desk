'use client';

import { FolderOpen, ScanLine, ShieldCheck, Upload } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { chooseAndImport } from '@/services/intakeService';

export function EmptyState() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 overflow-y-auto p-4">
      <section
        aria-labelledby="empty-title"
        className="w-full max-w-lg rounded-xl border border-dashed border-line-strong bg-panel/60 px-6 py-10 text-center sm:px-10"
      >
        <div className="mx-auto mb-5 flex size-12 items-center justify-center rounded-xl border border-line bg-raised">
          <ScanLine aria-hidden className="size-6 text-accent" strokeWidth={1.5} />
        </div>
        <h1 id="empty-title" className="text-lg font-semibold tracking-tight">
          Open DICOM images
        </h1>
        <p className="mx-auto mt-2 max-w-sm text-sm leading-relaxed text-fg-muted">
          Drop DICOM files or a whole folder anywhere in this window, or choose them from your computer.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button variant="primary" icon={Upload} onClick={() => void chooseAndImport()}>
            Upload DICOM
          </Button>
          <Button icon={FolderOpen} onClick={() => void chooseAndImport({ directory: true })}>
            Open folder
          </Button>
        </div>
        <p className="mt-7 text-xs leading-relaxed text-fg-muted">
          <ShieldCheck aria-hidden className="mr-1.5 inline size-4 align-[-3px] text-ok" strokeWidth={1.75} />
          Files are read locally in your browser and are never uploaded.
        </p>
      </section>
      <p className="max-w-lg text-center text-[11px] leading-relaxed text-fg-faint">
        Works best with single-frame CT and MR series in DICOM P10 format.
        <br />
        Educational project. Not a medical device and not for diagnostic use.
      </p>
    </div>
  );
}
