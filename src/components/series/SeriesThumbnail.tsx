'use client';

import { ImageOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getThumbnail } from '@/lib/cornerstone/thumbnails';
import { useViewerStore } from '@/store/viewerStore';
import type { DicomSeries } from '@/types/dicom';

/** Rendered size in CSS pixels; the preview scales to its box. */
const SIZE = 224;

type ThumbnailState = { status: 'loading' } | { status: 'ready'; url: string } | { status: 'error' };

/** Preview of a series' middle image, rendered by Cornerstone once the engine is ready. */
export function SeriesThumbnail({ series }: { series: DicomSeries }) {
  const engineReady = useViewerStore((s) => s.engine.status === 'ready');
  const middleId = series.instanceIds[Math.floor(series.instanceIds.length / 2)];
  const fileId = useViewerStore((s) => (middleId ? s.instances[middleId]?.fileId : undefined));
  // Files that could not be read may be readable again (Reconnect, Relink): try again.
  const fileAccessRevision = useViewerStore((s) => s.fileAccessRevision);
  const [state, setState] = useState<ThumbnailState>({ status: 'loading' });

  useEffect(() => {
    if (!engineReady || !fileId) return;
    let cancelled = false;
    getThumbnail(fileId, Math.round(SIZE * (window.devicePixelRatio || 1))).then(
      (url) => !cancelled && setState({ status: 'ready', url }),
      (error: unknown) => {
        console.warn('[DICOM Desk] Thumbnail unavailable', error);
        if (!cancelled) setState({ status: 'error' });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [engineReady, fileId, fileAccessRevision]);

  return (
    <div className="relative flex aspect-[5/4] w-full items-center justify-center overflow-hidden rounded bg-black">
      {state.status === 'ready' && (
        // A data URL rendered in the browser; next/image adds nothing here.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={state.url} alt="" width={SIZE} height={SIZE} className="size-full object-contain" />
      )}
      {state.status === 'loading' && <span className="absolute inset-0 animate-pulse bg-raised" />}
      {state.status === 'error' && (
        <ImageOff aria-label="Preview unavailable" className="size-5 text-fg-faint" strokeWidth={1.75} />
      )}
    </div>
  );
}
