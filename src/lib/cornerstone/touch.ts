import { requireCornerstone } from './imageIds';

/** A tap moves less than this (CSS pixels) and lasts less than TAP_MS. */
const TAP_SLOP = 10;
const TAP_MS = 500;

interface TouchOptions {
  /** The viewport's ids, to look up its tool group. */
  viewportId: string;
  renderingEngineId: string;
}

/**
 * Touch handling Cornerstone needs on a viewport element, beyond its own.
 *
 * 1. After a touch, browsers also send "compatibility" mouse events
 *    (mousemove, mousedown, mouseup, click) for pages written for the mouse.
 *    Cornerstone handles touch itself, so here those only do harm: its mouse
 *    listener holds the mousedown for its double-click check and replays it
 *    later, on the next pointer movement anywhere on the page, so a tap with
 *    Pointer HU left a second point (where the next tap was). Cancelling
 *    touchend stops the browser from sending them. Pointer events, which the
 *    panes use to become active, are not affected.
 *
 * 2. Cornerstone's Angle tool places its third point by following the mouse
 *    and finishing on a click; by touch it never moves that point. So while
 *    an angle waits for its third point, a one-finger tap is handed to it as
 *    a mouse move and a click at the same spot.
 *
 * Returns a function that removes the listeners.
 */
export function enableViewportTouch(element: HTMLDivElement, { viewportId, renderingEngineId }: TouchOptions): () => void {
  let start: { x: number; y: number; time: number } | null = null;

  const onTouchStart = (event: TouchEvent) => {
    const touch = event.touches.length === 1 ? event.touches[0] : undefined;
    start = touch ? { x: touch.clientX, y: touch.clientY, time: performance.now() } : null;
  };

  const onTouchEnd = (event: TouchEvent) => {
    if (event.cancelable) event.preventDefault();
    const touch = event.changedTouches[0];
    const began = start;
    start = null;
    if (!touch || !began || event.touches.length > 0) return;
    const isTap =
      Math.hypot(touch.clientX - began.x, touch.clientY - began.y) < TAP_SLOP && performance.now() - began.time < TAP_MS;
    if (isTap && angleAwaitsThirdPoint(element, viewportId, renderingEngineId)) {
      clickAt(element, touch.clientX, touch.clientY);
    }
  };

  element.addEventListener('touchstart', onTouchStart, { passive: true });
  element.addEventListener('touchend', onTouchEnd, { passive: false });
  return () => {
    element.removeEventListener('touchstart', onTouchStart);
    element.removeEventListener('touchend', onTouchEnd);
  };
}

/** True while a three-point angle tool (Angle, Flatfoot) has the left button and one of its angles has only two points. */
function angleAwaitsThirdPoint(element: HTMLDivElement, viewportId: string, renderingEngineId: string): boolean {
  const { tools } = requireCornerstone();
  const group = tools.ToolGroupManager.getToolGroupForViewport(viewportId, renderingEngineId);
  const tool = group?.getActivePrimaryMouseButtonTool();
  if (tool !== 'Angle' && tool !== 'Flatfoot') return false;
  const angles = tools.annotation.state.getAnnotations(tool, element) ?? [];
  return angles.some((angle) => (angle.data?.handles?.points?.length ?? 0) === 2);
}

/** The mouse input the Angle tool expects for its third point: a move, then a click, at one spot. */
function clickAt(element: HTMLDivElement, clientX: number, clientY: number): void {
  const init = { bubbles: true, cancelable: true, clientX, clientY, view: window };
  element.dispatchEvent(new MouseEvent('mousemove', { ...init, buttons: 0 }));
  element.dispatchEvent(new MouseEvent('mousedown', { ...init, button: 0, buttons: 1 }));
  element.dispatchEvent(new MouseEvent('mouseup', { ...init, button: 0, buttons: 0 }));
}
