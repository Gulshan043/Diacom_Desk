'use client';

import { Contrast, Images } from 'lucide-react';
import { useEffect, useRef, type PointerEvent } from 'react';
import { cn } from '@/lib/cn';
import { MPR_PLANE_LABELS, MPR_PLANES } from '@/lib/dicom/mpr';
import { mprCopyPlane, mprGoToSlice, mprToggleInvert } from '@/services/mprService';
import { copyPaneImage, goToImage, toggleInvert } from '@/services/viewerService';
import { selectPaneSeries, useViewerStore } from '@/store/viewerStore';

/** Smallest thumb, in CSS pixels, so long series stay grabbable. */
const MIN_THUMB = 40;

interface ScrollbarProps {
  /** 0-based position. */
  index: number;
  total: number;
  ready: boolean;
  inverted: boolean;
  /** Accessible names: the group, the slider, and what one step is ("Image", "Slice"). */
  groupLabel: string;
  sliderLabel: string;
  unit: string;
  counterTestId: string;
  onJump: (index: number) => void;
  onInvert: () => void;
  /** Copies the displayed image to the clipboard. */
  onCopy: () => void;
}

/**
 * Slim scrollbar drawn inside the image frame: an invert toggle on top, then a
 * thin track whose thumb shows the position in the stack. Dragging the thumb
 * or clicking the track jumps there; the wheel and keys work through the viewer.
 */
function Scrollbar({
  index,
  total,
  ready,
  inverted,
  groupLabel,
  sliderLabel,
  unit,
  counterTestId,
  onJump,
  onInvert,
  onCopy,
}: ScrollbarProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const canScroll = ready && total > 1;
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
    frame.current = requestAnimationFrame(() => onJump(target));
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
    // touch-none: a finger on the scrollbar scrolls slices, not the page. A
    // touch screen gets a wider column and thumb, easier to hit with a finger.
    <div
      role="group"
      aria-label={groupLabel}
      className="flex w-7 shrink-0 touch-none flex-col items-center bg-black select-none pointer-coarse:w-9"
    >
      <button
        type="button"
        title="Copy image to clipboard"
        aria-label="Copy image to clipboard"
        disabled={!ready}
        onClick={onCopy}
        className={cn(
          'mt-1 flex size-6 shrink-0 items-center justify-center rounded text-fg transition-colors hover:text-accent',
          'focus-visible:outline-2 focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-35',
          'pointer-coarse:size-8',
        )}
      >
        <Images aria-hidden className="size-4" strokeWidth={2} />
      </button>
      <button
        type="button"
        title="Invert (I)"
        aria-label="Invert image"
        aria-pressed={inverted}
        disabled={!ready}
        onClick={onInvert}
        className={cn(
          'mt-1 flex size-6 shrink-0 items-center justify-center rounded transition-colors pointer-coarse:size-8',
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
        aria-label={sliderLabel}
        aria-orientation="vertical"
        aria-valuemin={1}
        aria-valuemax={Math.max(total, 1)}
        aria-valuenow={index + 1}
        aria-valuetext={`${unit} ${index + 1} of ${total}`}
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
          className="absolute left-1/2 w-3.5 -translate-x-1/2 rounded-[5px] bg-[#5f5f68] transition-colors group-hover:bg-[#7a7a85] group-active:bg-[#8a8a96] pointer-coarse:w-5"
          style={{ height: thumbHeight, top: `calc((100% - ${thumbHeight}) * ${fraction})` }}
        />
      </div>
      <span className="sr-only" aria-live="polite" data-testid={counterTestId}>
        {total > 0 ? `${index + 1} / ${total}` : '–'} {unit.toLowerCase()}s
      </span>
    </div>
  );
}

/** The scrollbar of a stack pane: moves through the images of its series. */
export function SliceScrollbar({ pane }: { pane: number }) {
  const index = useViewerStore((s) => s.panes[pane]?.imageIndex ?? 0);
  const total = useViewerStore((s) => selectPaneSeries(s, pane)?.instanceIds.length ?? 0);
  const ready = useViewerStore((s) => s.panes[pane]?.viewport.status === 'ready');
  const inverted = useViewerStore((s) => {
    const viewport = s.panes[pane]?.viewport;
    return viewport?.status === 'ready' && viewport.view.inverted;
  });
  return (
    <Scrollbar
      index={index}
      total={total}
      ready={ready}
      inverted={inverted}
      groupLabel="Image navigation"
      sliderLabel="Image in series"
      unit="Image"
      counterTestId="slice-counter"
      onJump={(target) => goToImage(target, pane)}
      onInvert={() => toggleInvert(pane)}
      onCopy={() => copyPaneImage(pane)}
    />
  );
}

/** The scrollbar of an MPR plane: moves through the volume along the plane's normal. */
export function MprScrollbar({ plane }: { plane: number }) {
  const state = useViewerStore((s) => s.mpr?.planes[plane] ?? null);
  const ready = useViewerStore((s) => s.mpr?.load.status === 'ready') && state !== null;
  const name = MPR_PLANE_LABELS[MPR_PLANES[plane] ?? 'axial'];
  return (
    <Scrollbar
      index={state?.sliceIndex ?? 0}
      total={state?.sliceCount ?? 0}
      ready={ready}
      inverted={state?.view.inverted ?? false}
      groupLabel={`${name} navigation`}
      sliderLabel={`${name} slice`}
      unit="Slice"
      counterTestId={`mpr-counter-${MPR_PLANES[plane]}`}
      onJump={(target) => mprGoToSlice(target, plane)}
      onInvert={mprToggleInvert}
      onCopy={() => mprCopyPlane(plane)}
    />
  );
}
