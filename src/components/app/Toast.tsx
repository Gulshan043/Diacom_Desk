'use client';

import { Info } from 'lucide-react';
import { useEffect } from 'react';
import { PHONE_QUERY, useMediaQuery } from '@/hooks/useMediaQuery';
import { useViewerStore } from '@/store/viewerStore';

/** How long a toast stays up. */
const TOAST_MS = 3500;

/**
 * A short message near the bottom of the screen that goes away by itself,
 * e.g. why a tapped button is unavailable (touch screens have no tooltips).
 */
export function Toast({ inViewer = false, inReport = false }: { inViewer?: boolean; inReport?: boolean }) {
  const message = useViewerStore((s) => s.toast);
  const showToast = useViewerStore((s) => s.showToast);
  // On a phone the report covers the image: its messages show over the report instead (inReport).
  const isReportOpen = useViewerStore((s) => s.isReportPanelOpen);
  const isPhone = useMediaQuery(PHONE_QUERY);
  const reportCovers = isReportOpen && isPhone;

  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => showToast(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [message, showToast]);

  if (!message || (inViewer && reportCovers)) return null;
  return (
    <div
      className={
        inReport
          ? // On a phone the report covers the image: over the report's page, above its formatting bar.
            'pointer-events-none absolute inset-x-3 bottom-3 z-40 flex justify-center'
          : inViewer
            ? // Inside the image area only (never over the report), clear of each pane's
              // Key image button and slice scrollbar in the bottom-right corner.
              'pointer-events-none absolute bottom-3 left-3 right-16 z-40 flex justify-center'
            : 'pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4 max-sm:bottom-4'
      }
    >
      <p
        role="status"
        data-testid="toast"
        className="pointer-events-auto flex max-w-md items-start gap-2 rounded-lg border border-line-strong bg-raised px-3.5 py-2.5 text-[13px] leading-snug text-fg shadow-xl"
      >
        <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" strokeWidth={1.75} />
        {message}
      </p>
    </div>
  );
}
