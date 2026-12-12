'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** How far one press slides the tools: most of what is in view, so a tool at the edge stays in sight. */
const SLIDE_SHARE = 0.75;

/** Pressed to bring the tools beyond one end of the row into view; shown while there are some. */
function SlideButton({
  side,
  shown,
  compact,
  onClick,
}: {
  side: 'before' | 'after';
  shown: boolean;
  compact: boolean;
  onClick: () => void;
}) {
  const Icon = side === 'before' ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      // For the pointer only: every tool is reachable by keyboard, and focus scrolls it into view.
      tabIndex={-1}
      aria-hidden
      title={side === 'before' ? 'Earlier tools' : 'More tools'}
      onClick={onClick}
      className={cn(
        'absolute inset-y-0 z-10 flex items-center text-fg-muted transition-opacity duration-150 hover:text-fg motion-reduce:transition-none',
        // The tools fade out under it, so the one cut off at the edge still shows there is more.
        side === 'before'
          ? 'left-0 justify-start bg-linear-to-r from-panel from-55% to-transparent'
          : 'right-0 justify-end bg-linear-to-l from-panel from-55% to-transparent',
        compact ? 'w-9' : 'w-10',
        !shown && 'pointer-events-none opacity-0',
      )}
    >
      <span
        className={cn(
          'flex items-center justify-center rounded-md border border-line-strong bg-raised shadow-md shadow-black/40',
          compact ? 'mx-1 h-9 w-7' : 'size-7',
        )}
      >
        <Icon aria-hidden className="size-4" strokeWidth={1.8} />
      </span>
    </button>
  );
}

/**
 * The toolbar's tools in a row that slides sideways when it is too narrow for
 * them (a side panel open, and always on phones): an arrow at each end with
 * tools beyond it slides the row smoothly. No scrollbar, which would take the
 * buttons' height; a trackpad or a finger scrolls the row too, and so does a
 * mouse wheel over it.
 *
 * `className` places the row; `rowClassName` lays out the tools, by default
 * in a line as wide as they are and at least the row, so the last group can
 * keep to the right end. `compact` makes the arrows smaller (phones).
 */
export function ToolScroller({
  children,
  label,
  compact = false,
  className = 'h-full min-w-0 flex-1',
  rowClassName = 'flex h-full w-max min-w-full items-center',
}: {
  children: ReactNode;
  /** Makes the row a group with this name. */
  label?: string;
  compact?: boolean;
  className?: string;
  rowClassName?: string;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ before: false, after: false });

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const update = () => {
      // A pixel of slack: zoomed pages scroll by fractions of one.
      const before = row.scrollLeft > 1;
      const after = row.scrollLeft + row.clientWidth < row.scrollWidth - 1;
      setMore((current) => (current.before === before && current.after === after ? current : { before, after }));
    };
    update();
    row.addEventListener('scroll', update, { passive: true });
    // What fits changes with the row's width (panels, window) and the tools' (MPR adds Crosshairs).
    const observer = new ResizeObserver(update);
    observer.observe(row);
    if (row.firstElementChild) observer.observe(row.firstElementChild);
    return () => {
      row.removeEventListener('scroll', update);
      observer.disconnect();
    };
  }, []);

  const slide = (direction: -1 | 1) => {
    const row = rowRef.current;
    if (!row) return;
    const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    row.scrollBy({ left: direction * row.clientWidth * SLIDE_SHARE, behavior: smooth ? 'smooth' : 'auto' });
  };

  return (
    <div role={label ? 'group' : undefined} aria-label={label} className={cn('relative flex', className)}>
      <div
        ref={rowRef}
        className="flex h-full min-w-0 flex-1 overflow-x-auto overflow-y-hidden scrollbar-none"
        onWheel={(event) => {
          if (event.deltaX !== 0 || event.deltaY === 0) return;
          // Lines (Firefox's wheel) to pixels.
          event.currentTarget.scrollLeft += event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
        }}
      >
        <div className={rowClassName}>{children}</div>
      </div>
      <SlideButton side="before" shown={more.before} compact={compact} onClick={() => slide(-1)} />
      <SlideButton side="after" shown={more.after} compact={compact} onClick={() => slide(1)} />
    </div>
  );
}
