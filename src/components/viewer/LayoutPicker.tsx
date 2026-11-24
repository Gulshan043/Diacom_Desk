'use client';

import { LayoutGrid } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { cn } from '@/lib/cn';
import {
  MAX_LAYOUT_COLS,
  MAX_LAYOUT_ROWS,
  PRESET_LAYOUTS,
  layoutLabel,
  sameLayout,
  type GridLayout,
} from '@/lib/layout';
import { useViewerStore } from '@/store/viewerStore';
import { ToolbarButton } from './ToolbarButton';

const spoken = (layout: GridLayout) =>
  `${layout.rows} ${layout.rows === 1 ? 'row' : 'rows'} by ${layout.cols} ${layout.cols === 1 ? 'column' : 'columns'}`;

/** A small drawing of a layout: its panes as outlined cells. */
function LayoutIcon({ layout }: { layout: GridLayout }) {
  return (
    <span
      aria-hidden
      className="grid h-[18px] w-7 gap-px rounded-[2px] border border-current p-px"
      style={{
        gridTemplateColumns: `repeat(${layout.cols}, 1fr)`,
        gridTemplateRows: `repeat(${layout.rows}, 1fr)`,
      }}
    >
      {Array.from({ length: layout.rows * layout.cols }, (_, i) => (
        <span key={i} className="rounded-[1px] border border-current/70" />
      ))}
    </span>
  );
}

/**
 * Chooses how many image panes the viewer shows. "Custom layout" is a grid:
 * hovering highlights rows × columns and a click applies them. "Default
 * layouts" are one-click presets.
 */
export function LayoutPicker() {
  const layout = useViewerStore((s) => s.layout);
  const setLayout = useViewerStore((s) => s.setLayout);
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<GridLayout | null>(null);
  const [position, setPosition] = useState<CSSProperties>({});
  const anchorRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);

  const close = (refocus = false) => {
    setOpen(false);
    setHover(null);
    if (refocus) anchorRef.current?.querySelector('button')?.focus();
  };

  const choose = (next: GridLayout) => {
    setLayout(next);
    close(true);
  };

  // The toolbar scrolls sideways, which would clip an absolutely placed popup,
  // so it is fixed to the window under its button.
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const anchor = anchorRef.current?.getBoundingClientRect();
      const width = popupRef.current?.offsetWidth ?? 0;
      if (!anchor) return;
      const left = Math.min(Math.max(8, anchor.left + anchor.width / 2 - width / 2), window.innerWidth - width - 8);
      // Below the button, or above it when the toolbar sits at the bottom of the screen.
      const height = popupRef.current?.offsetHeight ?? 0;
      const fitsBelow = anchor.bottom + 6 + height <= window.innerHeight - 8;
      setPosition({ top: fitsBelow ? anchor.bottom + 6 : Math.max(8, anchor.top - height - 6), left });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open]);

  // Opening focuses the current layout; outside clicks and Escape close.
  useEffect(() => {
    if (!open) return;
    popupRef.current?.querySelector<HTMLButtonElement>('[data-current]')?.focus();
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!popupRef.current?.contains(target) && !anchorRef.current?.contains(target)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close(true);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const shown = hover ?? layout;

  return (
    <div ref={anchorRef} className="h-full max-sm:w-full">
      <ToolbarButton
        icon={LayoutGrid}
        label={`Layout: ${layoutLabel(layout)}`}
        text={layout.rows * layout.cols > 1 ? `Layout ${layoutLabel(layout)}` : 'Layout'}
        expanded={open}
        pressed={open}
        onClick={() => (open ? close() : setOpen(true))}
      />
      {open && (
        <div
          ref={popupRef}
          role="dialog"
          aria-label="Viewport layout"
          className="fixed z-50 w-60 rounded-lg border border-line-strong bg-panel p-3 shadow-2xl shadow-black/60"
          style={position}
        >
          <div className="mb-2 flex items-baseline justify-between">
            <h2 className="text-[12px] font-semibold text-fg-muted">Custom layout</h2>
            <span className="text-[12px] font-medium text-accent tabular-nums" aria-live="polite">
              {layoutLabel(shown)}
            </span>
          </div>
          <div
            role="group"
            aria-label="Custom layout"
            className="grid gap-1 rounded-md bg-sunken p-1.5"
            style={{ gridTemplateColumns: `repeat(${MAX_LAYOUT_COLS}, 1fr)` }}
            onPointerLeave={() => setHover(null)}
          >
            {Array.from({ length: MAX_LAYOUT_ROWS * MAX_LAYOUT_COLS }, (_, i) => {
              const cell = { rows: Math.floor(i / MAX_LAYOUT_COLS) + 1, cols: (i % MAX_LAYOUT_COLS) + 1 };
              const lit = cell.rows <= shown.rows && cell.cols <= shown.cols;
              const current = sameLayout(cell, layout);
              return (
                <button
                  key={i}
                  type="button"
                  aria-label={spoken(cell)}
                  aria-pressed={current}
                  data-current={current || undefined}
                  onPointerEnter={() => setHover(cell)}
                  onFocus={() => setHover(cell)}
                  onClick={() => choose(cell)}
                  className={cn(
                    'h-7 rounded-[3px] border transition-colors focus-visible:outline-2 focus-visible:outline-accent',
                    lit ? 'border-accent/70 bg-accent/35' : 'border-line-strong bg-raised hover:bg-hover',
                  )}
                />
              );
            })}
          </div>

          <h2 className="mt-3 mb-2 border-t border-line pt-3 text-[12px] font-semibold text-fg-muted">
            Default layouts
          </h2>
          <div role="group" aria-label="Default layouts" className="flex items-center justify-between">
            {PRESET_LAYOUTS.map((preset) => {
              const current = sameLayout(preset, layout);
              return (
                <button
                  key={layoutLabel(preset)}
                  type="button"
                  title={layoutLabel(preset)}
                  aria-label={spoken(preset)}
                  aria-pressed={current}
                  onClick={() => choose(preset)}
                  className={cn(
                    'flex size-10 items-center justify-center rounded-md transition-colors',
                    'focus-visible:outline-2 focus-visible:outline-accent',
                    current ? 'bg-accent-soft text-accent' : 'text-fg-muted hover:bg-raised hover:text-fg',
                  )}
                >
                  <LayoutIcon layout={preset} />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
