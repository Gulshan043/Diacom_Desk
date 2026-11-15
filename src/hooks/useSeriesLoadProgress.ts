'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import {
  getImageLoadVersion,
  getSeriesLoadProgress,
  subscribeToImageLoads,
  type SeriesLoadProgress,
} from '@/lib/cornerstone/loadProgress';
import { useViewerStore } from '@/store/viewerStore';
import type { DicomSeries } from '@/types/dicom';

const serverVersion = () => 0;
const noop = () => {};

/** Live count of a series' images in Cornerstone's cache (and of those that failed). */
export function useSeriesLoadProgress(series: DicomSeries): SeriesLoadProgress {
  const engineReady = useViewerStore((s) => s.engine.status === 'ready');
  const instances = useViewerStore((s) => s.instances);
  // Cornerstone's event target exists only once the engine is ready: subscribe then.
  const subscribe = useCallback(
    (listener: () => void) => (engineReady ? subscribeToImageLoads(listener) : noop),
    [engineReady],
  );
  const version = useSyncExternalStore(subscribe, getImageLoadVersion, serverVersion);

  return useMemo(() => {
    if (!engineReady) return { loaded: 0, failed: 0, total: series.instanceIds.length };
    const fileIds = series.instanceIds.flatMap((id) => instances[id]?.fileId ?? []);
    return getSeriesLoadProgress(fileIds);
    // `version` is the cache snapshot: recompute whenever it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engineReady, instances, series.instanceIds, version]);
}
