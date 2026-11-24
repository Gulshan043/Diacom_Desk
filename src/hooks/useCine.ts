'use client';

import { useEffect } from 'react';
import { cineStep } from '@/services/viewerService';
import { selectCanCine, useViewerStore } from '@/store/viewerStore';

/**
 * Cine mode: while playing, steps the active pane through its series at the
 * chosen frames per second, looping back to the first image after the last.
 * Playback stops when the series cannot play (one image, MPR) or the viewer closes.
 */
export function useCine(): void {
  const playing = useViewerStore((s) => s.isCinePlaying);
  const fps = useViewerStore((s) => s.cineFps);
  const canPlay = useViewerStore(selectCanCine);

  useEffect(() => {
    if (playing && !canPlay) useViewerStore.getState().setCinePlaying(false);
  }, [playing, canPlay]);

  useEffect(() => {
    if (!playing || !canPlay) return;
    const timer = window.setInterval(cineStep, 1000 / fps);
    return () => window.clearInterval(timer);
  }, [playing, canPlay, fps]);

  // Leaving the viewer (study list, close all) stops playback.
  useEffect(() => () => useViewerStore.getState().setCinePlaying(false), []);
}
