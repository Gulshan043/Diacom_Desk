'use client';

import { Star, Trash2 } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { onMenuKeyDown, useAnchoredPopup } from '@/hooks/useAnchoredPopup';
import { cn } from '@/lib/cn';
import { isUsableRegion, type CaptureRegion, type Point } from '@/lib/cornerstone/captureRegion';
import type { KeyImageKind } from '@/store/viewerStore';
import { KEY_IMAGE_KINDS, KEY_IMAGE_KIND_ORDER } from './keyImageKinds';

/** How a pane's image is taken as a key image. */
export type KeyImageMode = KeyImageKind;

/** The modes that first ask for a part of the image. */
export type KeyImagePick = Extract<KeyImageMode, 'selection' | 'freeform'>;

/**
 * The Key image button in a pane's bottom-right corner: a star opening a menu
 * of the ways to capture the pane's image as a key image (kept for the
 * study's report, see KeyImagesDialog). While the image on screen has been
 * captured (`captured`: how many times) the star is filled and boxed in the
 * accent colour, and its menu updates that key image instead (the new capture
 * takes its place) or deletes it.
 */
export function KeyImageMenu({
  captured,
  onChoose,
  onRemove,
}: {
  captured: number;
  /** `replace`: the image is captured, so the new capture takes the place of its key image. */
  onChoose: (mode: KeyImageMode, replace: boolean) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  // Above the star, right edges lined up; outside clicks and Escape close.
  const { anchorRef, popupRef, position, close } = useAnchoredPopup(open, () => setOpen(false), {
    above: true,
    alignEnd: true,
  });
  const isCaptured = captured > 0;

  // Opening focuses the first entry, for the keyboard.
  useEffect(() => {
    if (open) popupRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
  }, [open, popupRef]);

  const times = captured > 1 ? ` (${captured} times)` : '';

  return (
    <div ref={anchorRef} className="absolute right-2 bottom-2 z-10">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={isCaptured ? 'Key image (this image is captured)' : 'Key image'}
        title={
          isCaptured
            ? `Key image: this image is captured${times}. Update or delete it`
            : 'Key image: capture this image for the report'
        }
        onClick={() => (open ? close() : setOpen(true))}
        className={cn(
          'flex size-7 items-center justify-center rounded-md transition-colors',
          'hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-accent',
          isCaptured ? 'bg-black/40 text-accent ring-1 ring-accent' : 'text-white/80 hover:text-white',
          open && 'bg-white/15',
          open && !isCaptured && 'text-white',
        )}
      >
        <Star
          aria-hidden
          className={cn('size-4 drop-shadow-[0_1px_2px_rgb(0_0_0/0.9)]', isCaptured && 'fill-current')}
          strokeWidth={1.75}
        />
      </button>
      {open &&
        // On the page itself: the pane clips what overflows it.
        createPortal(
          <div
            ref={popupRef}
            role="menu"
            aria-label={isCaptured ? 'Update the key image' : 'Key image'}
            onKeyDown={(event) => onMenuKeyDown(event, popupRef, close)}
            className="fixed z-50 min-w-52 rounded-lg border border-line-strong bg-panel p-1 shadow-2xl shadow-black/60"
            style={position}
          >
            {isCaptured && (
              <p className="px-2.5 pt-1.5 pb-1 text-[11px] font-semibold tracking-wider text-fg-muted uppercase">
                Update the key image
              </p>
            )}
            {KEY_IMAGE_KIND_ORDER.map((mode) => {
              const { label, description, icon: Icon } = KEY_IMAGE_KINDS[mode];
              return (
                <button
                  key={mode}
                  type="button"
                  role="menuitem"
                  title={isCaptured ? `${description}, in place of this image's key image` : description}
                  onClick={() => {
                    close();
                    onChoose(mode, isCaptured);
                  }}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-[13px] text-fg transition-colors',
                    'hover:bg-raised hover:text-accent focus-visible:bg-raised focus-visible:text-accent focus-visible:outline-none',
                  )}
                >
                  <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.6} />
                  <span className="flex-1">{label}</span>
                </button>
              );
            })}
            {isCaptured && (
              <button
                type="button"
                role="menuitem"
                title="Delete the key image taken from this image"
                onClick={() => {
                  close(true);
                  onRemove();
                }}
                className={cn(
                  'mt-1 flex w-full items-center gap-3 rounded-md border-t border-line px-2.5 pt-2.5 pb-2 text-left text-[13px] text-danger transition-colors',
                  'hover:bg-raised focus-visible:bg-raised focus-visible:outline-none',
                )}
              >
                <Trash2 aria-hidden className="size-4 shrink-0" strokeWidth={1.6} />
                <span className="flex-1">{captured > 1 ? `Delete ${captured} key images` : 'Delete key image'}</span>
              </button>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}

const HINTS: Record<KeyImagePick, string> = {
  selection: 'Drag over the part of the image to keep',
  freeform: 'Draw around the part of the image to keep',
};

/** Freeform points closer than this (CSS pixels) to the last one are skipped. */
const MIN_STEP = 2;

/**
 * Over a pane while a part of its image is chosen for a key image: a drag
 * draws a rectangle (Selection) or an outline (Freeform), and letting go
 * picks it. Escape or a right-click cancels; a click without a drag does
 * nothing. Covers the image, so the viewer's tools are out of the way.
 */
export function KeyImagePicker({
  mode,
  onPick,
  onCancel,
}: {
  mode: KeyImagePick;
  onPick: (region: CaptureRegion) => void;
  onCancel: () => void;
}) {
  const layerRef = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const [points, setPoints] = useState<Point[]>([]);
  const cancel = useEffectEvent(onCancel);

  // Escape cancels, before the viewer's keys see it.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      cancel();
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, []);

  /** The pointer's place on the layer, kept inside it. */
  const pointOf = (event: ReactPointerEvent) => {
    const box = layerRef.current?.getBoundingClientRect();
    if (!box) return { x: 0, y: 0 };
    return {
      x: Math.min(Math.max(0, event.clientX - box.left), box.width),
      y: Math.min(Math.max(0, event.clientY - box.top), box.height),
    };
  };

  const region = (all: Point[]): CaptureRegion | null => {
    if (all.length < 2) return null;
    return mode === 'selection' ? { kind: 'rect', from: all[0]!, to: all.at(-1)! } : { kind: 'outline', points: all };
  };

  const drawn = region(points);
  const outline = points.map((p) => `${p.x},${p.y}`).join(' ');

  return (
    <div
      ref={layerRef}
      role="application"
      aria-label={HINTS[mode]}
      className="absolute inset-0 z-20 cursor-crosshair touch-none select-none"
      onContextMenu={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        pointerId.current = event.pointerId;
        setPoints([pointOf(event)]);
      }}
      onPointerMove={(event) => {
        if (event.pointerId !== pointerId.current) return;
        const point = pointOf(event);
        setPoints((current) => {
          if (mode === 'selection') return [current[0] ?? point, point];
          const last = current.at(-1);
          return last && Math.hypot(point.x - last.x, point.y - last.y) < MIN_STEP ? current : [...current, point];
        });
      }}
      onPointerUp={(event) => {
        if (event.pointerId !== pointerId.current) return;
        pointerId.current = null;
        const chosen = region([...points, pointOf(event)]);
        setPoints([]);
        if (chosen && isUsableRegion(chosen)) onPick(chosen);
      }}
      onPointerCancel={() => {
        pointerId.current = null;
        setPoints([]);
      }}
    >
      <svg aria-hidden className="pointer-events-none absolute inset-0 size-full">
        {drawn?.kind === 'rect' && (
          <rect
            x={Math.min(drawn.from.x, drawn.to.x)}
            y={Math.min(drawn.from.y, drawn.to.y)}
            width={Math.abs(drawn.to.x - drawn.from.x)}
            height={Math.abs(drawn.to.y - drawn.from.y)}
            className="fill-accent/15 stroke-accent"
            strokeWidth={1.5}
            strokeDasharray="5 4"
          />
        )}
        {drawn?.kind === 'outline' && (
          <polygon points={outline} className="fill-accent/15 stroke-accent" strokeWidth={1.5} strokeLinejoin="round" />
        )}
      </svg>
      <p className="pointer-events-none absolute top-2 left-1/2 max-w-[90%] -translate-x-1/2 rounded-md bg-black/80 px-3 py-1.5 text-center text-xs text-white">
        {HINTS[mode]} · Esc cancels
      </p>
    </div>
  );
}
