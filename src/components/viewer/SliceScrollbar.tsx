'use client';

import { Contrast } from 'lucide-react';
import { useEffect, useRef, type PointerEvent } from 'react';
import { cn } from '@/lib/cn';
import { goToImage, toggleInvert } from '@/services/viewerService';
import { selectPaneSeries, useViewerStore } from '@/store/viewerStore';

/** Smallest thumb, in CSS pixels, so long series stay grabbable. */
const MIN_THUMB = 40;

/**
 * Slim scrollbar for the image stack, drawn inside the image frame: an invert
 * toggle on top, then a thin track whose thumb shows where the current image
 * sits in the series. Dragging the thumb or clicking the track jumps there;
 * the wheel, arrow, Page and Home/End keys work through the viewer.
 */
export function SliceScrollbar({ pane }: { pane: number }) {
  const index = useViewerStore((s) => s.panes[pane]?.imageIndex ?? 0);
  const total = useViewerStore((s) => selectPaneSeries(s, pane)?.instanceIds.length ?? 0);
  const isReady = useViewerStore((s) => s.panes[pane]?.viewport.status === 'ready');
  const inverted = useViewerStore((s) => {
    const viewport = s.panes[pane]?.viewport;
    return viewport?.status === 'ready' && viewport.view.inverted;
  });
  const trackRef = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const canScroll = isReady && total > 1;
  const fraction = total > 1 ? index / (total - 1) : 0;
  const thumbHeight = `max(${MIN_THUMB}px, ${100 / Math.max(total, 1)}%)`;

  const indexAt = (clientY: number): number => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || total <= 1) return 0;
    const thumb = Math.max(MIN_THUMB, rect.height / total);
    const usable = rect.height - thumb;
    const f = usable > 0 ? (clientY - rect.top - thumb / 2) / usable : 0;
    return Math.round(Math.min(Math.max(f, 0), 1) * (total - 1));
  };

  // One image request per frame while dragging.
  const jumpTo = (clientY: number) => {
    const target = indexAt(clientY);
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => goToImage(target, pane));
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!canScroll || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus();
    jumpTo(event.clientY);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) jumpTo(event.clientY);
  };

  return (
    <div role="group" aria-label="Image navigation" className="flex w-7 shrink-0 flex-col items-center bg-black select-none">
      <button
        type="button"
        title="Invert (I)"
        aria-label="Invert image"
        aria-pressed={inverted}
        disabled={!isReady}
        onClick={() => toggleInvert(pane)}
        className={cn(
          'mt-1 flex size-6 shrink-0 items-center justify-center rounded transition-colors',
          'focus-visible:outline-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-35',
          inverted ? 'text-accent' : 'text-fg hover:text-accent',
        )}
      >
        <Contrast aria-hidden className="size-4" strokeWidth={2} />
      </button>
      <div
        ref={trackRef}
        role="slider"
        tabIndex={canScroll ? 0 : -1}
        aria-label="Image in series"
        aria-orientation="vertical"
        aria-valuemin={1}
        aria-valuemax={Math.max(total, 1)}
        aria-valuenow={index + 1}
        aria-valuetext={`Image ${index + 1} of ${total}`}
        aria-disabled={!canScroll}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        className={cn(
          'group relative mt-1.5 mb-2 w-full flex-1 rounded-sm',
          'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent',
          canScroll ? 'cursor-pointer' : 'opacity-40',
        )}
      >
        <div aria-hidden className="absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 rounded-full bg-[#46464d]" />
        <div
          aria-hidden
          className="absolute left-1/2 w-3.5 -translate-x-1/2 rounded-[5px] bg-[#5f5f68] transition-colors group-hover:bg-[#7a7a85] group-active:bg-[#8a8a96]"
          style={{ height: thumbHeight, top: `calc((100% - ${thumbHeight}) * ${fraction})` }}
        />
      </div>
      <span className="sr-only" aria-live="polite" data-testid="slice-counter">
        {total > 0 ? `${index + 1} / ${total}` : '–'} images
      </span>
    </div>
  );
}
