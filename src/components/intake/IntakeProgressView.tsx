'use client';

import { Button } from '@/components/ui/Button';
import { cancelImport } from '@/services/intakeService';
import { useViewerStore } from '@/store/viewerStore';

const count = new Intl.NumberFormat('en-US');

export function IntakeProgressView() {
  const { phase, processed, total } = useViewerStore((s) => s.intake);
  const extracting = phase === 'extracting';
  const percent = total > 0 ? Math.round((processed / total) * 100) : 0;

  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm">
        <div className="mb-2 flex items-baseline justify-between gap-4 text-[13px]">
          <span id="intake-label" className="font-medium">
            {extracting ? 'Extracting ZIP archive…' : 'Reading DICOM headers…'}
          </span>
          <span className="tabular-nums text-fg-muted">
            {count.format(processed)} / {count.format(total)} files
          </span>
        </div>
        <div
          role="progressbar"
          aria-labelledby="intake-label"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={processed}
          className="h-1 overflow-hidden rounded-full bg-line"
        >
          <div className="h-full rounded-full bg-accent transition-[width] duration-150" style={{ width: `${percent}%` }} />
        </div>
        <div className="mt-4 flex items-center justify-between">
          <p className="text-xs text-fg-faint">
            {extracting ? 'Unpacked in your browser; nothing is uploaded.' : 'Pixel data is not read at this stage.'}
          </p>
          <Button variant="ghost" size="sm" onClick={cancelImport}>
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}
