'use client';

import { useRef, useState, type RefObject } from 'react';

/*
 * The width of the template page's settings panel, beside the editor: the
 * user drags the panel's right edge (or focuses it and uses the arrow keys);
 * a double-click restores the default. Kept in this browser.
 */

export const TEMPLATE_PANEL_DEFAULT_WIDTH = 320;
const MIN_WIDTH = 240;
/** The editor keeps at least this much of the window. */
const EDITOR_MIN_WIDTH = 480;
const MAX_WIDTH = 720;
const STORAGE_KEY = 'dicom-desk:template-panel-width';

/** The CSS variable on the panel holding its width (the panel reads it from lg). */
export const TEMPLATE_PANEL_WIDTH_VAR = '--template-panel-width';

export function clampPanelWidth(width: number, viewportWidth: number): number {
  const max = Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, viewportWidth - EDITOR_MIN_WIDTH));
  return Math.round(Math.min(max, Math.max(MIN_WIDTH, width)));
}

export function loadPanelWidth(): number {
  if (typeof window === 'undefined') return TEMPLATE_PANEL_DEFAULT_WIDTH;
  try {
    const stored = Number(window.localStorage.getItem(STORAGE_KEY));
    return Number.isFinite(stored) && stored > 0 ? clampPanelWidth(stored, window.innerWidth) : TEMPLATE_PANEL_DEFAULT_WIDTH;
  } catch {
    return TEMPLATE_PANEL_DEFAULT_WIDTH;
  }
}

function savePanelWidth(width: number): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(width));
  } catch {
    // Private mode or storage full: the width lasts for this visit only.
  }
}

/**
 * The panel's right edge, as a separator. While dragging, the width is
 * written straight to the panel's CSS variable, so the page (and its
 * editors) do not re-render on every pointer move; it is kept on release.
 */
export function PanelResizeHandle({
  panelRef,
  width,
  onWidth,
}: {
  panelRef: RefObject<HTMLElement | null>;
  width: number;
  onWidth: (width: number) => void;
}) {
  const drag = useRef<{ pointerId: number; startX: number; startWidth: number; width: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const keep = (next: number) => {
    const clamped = clampPanelWidth(next, window.innerWidth);
    onWidth(clamped);
    savePanelWidth(clamped);
  };

  const endDrag = () => {
    const current = drag.current;
    if (!current) return;
    drag.current = null;
    setDragging(false);
    keep(current.width);
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Template details width"
      aria-valuemin={MIN_WIDTH}
      aria-valuemax={MAX_WIDTH}
      aria-valuenow={width}
      tabIndex={0}
      title="Drag to resize the details and the editor. Double-click for the default width."
      data-dragging={dragging || undefined}
      className="group absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize touch-none outline-none max-lg:hidden"
      onPointerDown={(event) => {
        const panel = panelRef.current;
        if (event.button !== 0 || !panel) return;
        // No text selection, and the pointer stays with the handle wherever it goes.
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        const startWidth = panel.getBoundingClientRect().width;
        drag.current = { pointerId: event.pointerId, startX: event.clientX, startWidth, width: startWidth };
        setDragging(true);
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (!current || event.pointerId !== current.pointerId) return;
        // The panel is on the left: moving right widens it.
        current.width = clampPanelWidth(current.startWidth + event.clientX - current.startX, window.innerWidth);
        panelRef.current?.style.setProperty(TEMPLATE_PANEL_WIDTH_VAR, `${current.width}px`);
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onDoubleClick={() => keep(TEMPLATE_PANEL_DEFAULT_WIDTH)}
      onKeyDown={(event) => {
        const step = event.shiftKey ? 128 : 32;
        const next =
          event.key === 'ArrowRight'
            ? width + step
            : event.key === 'ArrowLeft'
              ? width - step
              : event.key === 'Home'
                ? MIN_WIDTH
                : event.key === 'End'
                  ? MAX_WIDTH
                  : null;
        if (next === null) return;
        event.preventDefault();
        keep(next);
      }}
    >
      {/* A line on the edge while hovered, focused or dragged. */}
      <span
        aria-hidden
        className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 transition-colors group-hover:bg-accent/60 group-focus-visible:bg-accent group-data-dragging:bg-accent"
      />
    </div>
  );
}
