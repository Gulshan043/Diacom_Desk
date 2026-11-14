'use client';

import { TriangleAlert, X } from 'lucide-react';
import { IconButton } from '@/components/ui/Button';
import { useViewerStore } from '@/store/viewerStore';

export function ErrorBanner() {
  const error = useViewerStore((s) => s.error);
  const setError = useViewerStore((s) => s.setError);
  if (!error) return null;

  return (
    <div
      role="alert"
      className="flex items-start gap-3 border-b border-danger/30 bg-danger/10 px-4 py-2.5 text-[13px] text-fg"
    >
      <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-danger" strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <span className="font-medium">{error.title}.</span> <span className="text-fg-muted">{error.message}</span>
      </div>
      <IconButton icon={X} label="Dismiss" className="-my-1 size-7" onClick={() => setError(null)} />
    </div>
  );
}
