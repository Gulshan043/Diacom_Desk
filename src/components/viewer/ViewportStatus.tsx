'use client';

import { FolderSearch, ImageOff, LoaderCircle, PlugZap, TriangleAlert, Upload } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { reconnectSource, relinkSource } from '@/services/libraryService';
import { useViewerStore, type SourceAction } from '@/store/viewerStore';

/** The button that can make the files readable again. Each runs from the click, as the browser requires. */
function SourceActionButton({ action }: { action: SourceAction }) {
  const setUploadDialogOpen = useViewerStore((s) => s.setUploadDialogOpen);
  if (action.kind === 'reconnect') {
    return (
      <Button variant="primary" icon={PlugZap} onClick={() => void reconnectSource(action.sourceId)}>
        Reconnect
      </Button>
    );
  }
  if (action.kind === 'relink') {
    return (
      <Button variant="primary" icon={FolderSearch} onClick={() => void relinkSource(action.sourceId)}>
        Relink
      </Button>
    );
  }
  return (
    <Button variant="primary" icon={Upload} onClick={() => setUploadDialogOpen(true)}>
      Choose files again
    </Button>
  );
}

/** Loading indicator, error state and notices layered over a pane. */
export function ViewportStatus({ pane }: { pane: number }) {
  const viewport = useViewerStore((s) => s.panes[pane]?.viewport);
  if (!viewport) return null;

  if (viewport.status === 'loading') {
    return (
      <div role="status" className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <div className="flex items-center gap-2 rounded-md bg-black/70 px-3 py-2 text-[13px] text-fg-muted">
          <LoaderCircle aria-hidden className="size-4 animate-spin text-accent" />
          Loading image…
        </div>
      </div>
    );
  }

  if (viewport.status === 'error') {
    return (
      <div role="alert" className="absolute inset-0 flex items-center justify-center bg-black p-6">
        <div className="max-w-sm text-center">
          <ImageOff aria-hidden className="mx-auto mb-3 size-8 text-fg-faint" strokeWidth={1.5} />
          <p className="text-sm font-medium text-fg">Image unavailable</p>
          <p className="mt-1.5 text-[13px] leading-relaxed text-fg-muted">{viewport.message}</p>
          {viewport.action && (
            <div className="mt-4 flex justify-center">
              <SourceActionButton action={viewport.action} />
            </div>
          )}
        </div>
      </div>
    );
  }

  if (viewport.status === 'ready' && viewport.notice) {
    return (
      <div
        role="status"
        className="pointer-events-none absolute inset-x-0 bottom-10 flex justify-center px-4"
      >
        <p className="flex items-center gap-2 rounded-md border border-warn/30 bg-black/80 px-3 py-1.5 text-xs text-warn">
          <TriangleAlert aria-hidden className="size-3.5" strokeWidth={2} />
          {viewport.notice}
        </p>
      </div>
    );
  }

  return null;
}
