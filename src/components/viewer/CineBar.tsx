'use client';

import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { cineStep, toggleCine } from '@/services/viewerService';
import { CINE_MAX_FPS, CINE_MIN_FPS, useViewerStore } from '@/store/viewerStore';

const buttonClass =
  'grid size-8 shrink-0 place-items-center rounded-md text-fg-muted transition-colors hover:bg-hover hover:text-fg ' +
  'focus-visible:outline-2 focus-visible:outline-accent';

/**
 * Cine controls floating over the bottom of the image, opened by the toolbar's
 * Cine button: play or pause, one image back or forward, the speed in frames
 * per second, and close (which also stops playback).
 */
export function CineBar() {
  const open = useViewerStore((s) => s.isCineOpen);
  const playing = useViewerStore((s) => s.isCinePlaying);
  const fps = useViewerStore((s) => s.cineFps);
  const setFps = useViewerStore((s) => s.setCineFps);
  const setOpen = useViewerStore((s) => s.setCineOpen);
  if (!open) return null;

  return (
    <div
      role="group"
      aria-label="Cine controls"
      className="absolute bottom-3 left-1/2 z-10 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-1 rounded-lg border border-line-strong bg-panel/95 px-1.5 py-1 shadow-xl shadow-black/50 backdrop-blur-sm"
    >
      <button
        type="button"
        aria-label={playing ? 'Pause' : 'Play'}
        title={playing ? 'Pause (Space)' : 'Play (Space)'}
        onClick={toggleCine}
        className={cn(buttonClass, 'text-accent hover:text-accent-strong')}
      >
        {playing ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
      </button>
      <button type="button" aria-label="Previous image" title="Previous image" onClick={() => cineStep(-1)} className={buttonClass}>
        <ChevronLeft aria-hidden className="size-4" />
      </button>
      <input
        type="range"
        aria-label="Cine speed"
        aria-valuetext={`${fps} frames per second`}
        min={CINE_MIN_FPS}
        max={CINE_MAX_FPS}
        step={1}
        value={fps}
        onChange={(event) => setFps(Number(event.currentTarget.value))}
        className="h-8 w-28 min-w-0 flex-1 accent-accent sm:w-44"
      />
      <button type="button" aria-label="Next image" title="Next image" onClick={() => cineStep(1)} className={buttonClass}>
        <ChevronRight aria-hidden className="size-4" />
      </button>
      <span className="w-12 shrink-0 text-center text-[11px] text-fg-muted tabular-nums" aria-hidden>
        {fps} <span className="text-[9px] text-fg-faint uppercase">fps</span>
      </span>
      <button type="button" aria-label="Close cine controls" title="Close" onClick={() => setOpen(false)} className={buttonClass}>
        <X aria-hidden className="size-4" />
      </button>
    </div>
  );
}
