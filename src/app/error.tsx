'use client';

import { TriangleAlert } from 'lucide-react';
import { useEffect } from 'react';
import { Button } from '@/components/ui/Button';

/** Shown instead of the app if rendering throws, rather than a blank page. */
export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error('[DICOM Desk] Unexpected error', error);
  }, [error]);

  return (
    <div className="flex h-dvh items-center justify-center p-6">
      <div role="alert" className="max-w-md text-center">
        <TriangleAlert aria-hidden className="mx-auto mb-4 size-8 text-danger" strokeWidth={1.5} />
        <h1 className="text-lg font-semibold">Something went wrong</h1>
        <p className="mt-2 text-sm leading-relaxed text-fg-muted">
          DICOM Desk ran into an unexpected problem. Your files never left this computer. Try again, or reload the page
          and open the files again.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Button variant="primary" onClick={reset}>
            Try again
          </Button>
          <Button onClick={() => window.location.reload()}>Reload page</Button>
        </div>
      </div>
    </div>
  );
}
