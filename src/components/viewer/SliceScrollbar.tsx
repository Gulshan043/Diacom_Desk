'use client';

import { ChevronDown, ChevronUp, type LucideIcon } from 'lucide-react';
import { useEffect, useRef, type PointerEvent } from 'react';
import { cn } from '@/lib/cn';
import { goToImage, stepImage } from '@/services/viewerService';
import { selectSelectedSeries, useViewerStore } from '@/store/viewerStore';

/** Smallest thumb, in CSS pixels, so long series stay grabbable. */
const MIN_THUMB = 20;

function StepButton({
  icon: Icon,
  label,
  disabled,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex h-7 w-full shrink-0 items-center justify-center text-fg-muted transition-colors hover:bg-raised hover:text-fg',
        'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-35',
      )}
    >
      <Icon aria-hidden className="size-4" strokeWidth={1.75} />
    </button>
  );
}

/**
 * Vertical scrollbar for the image stack: the thumb shows where the current
 * image sits in the series; dragging it or clicking the track jumps there.
 * Arrow, Page and Home/End keys work through the viewer shortcuts.
 */
export function SliceScrollbar() {
  const index = useViewerStore((s) => s.currentImageIndex);
  const total = useViewerStore((s) => selectSelectedSeries(s)?.instanceIds.length ?? 0);
  const isReady = useViewerStore((s) => s.viewport.status === 'ready');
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
    frame.current = requestAnimationFrame(() => goToImage(target));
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
    <div
      role="group"
      aria-label="Image navigation"
      className="flex w-6 shrink-0 flex-col border-l border-line bg-panel select-none"
    >
      <StepButton icon={ChevronUp} label="Previous image (↑)" disabled={!canScroll || index <= 0} onClick={() => stepImage(-1)} />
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
          'relative mx-auto my-1 w-2.5 flex-1 rounded-full bg-raised',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
          canScroll ? 'cursor-pointer' : 'opacity-40',
        )}
      >
        <div
          aria-hidden
          className="absolute inset-x-0 rounded-full bg-accent/80 hover:bg-accent"
          style={{ height: thumbHeight, top: `calc((100% - ${thumbHeight}) * ${fraction})` }}
        />
      </div>
      <StepButton
        icon={ChevronDown}
        label="Next image (↓)"
        disabled={!canScroll || index >= total - 1}
        onClick={() => stepImage(1)}
      />
      <span className="sr-only" aria-live="polite" data-testid="slice-counter">
        {total > 0 ? `${index + 1} / ${total}` : '–'} images
      </span>
    </div>
  );
}
