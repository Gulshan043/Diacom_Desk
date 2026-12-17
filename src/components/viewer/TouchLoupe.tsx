'use client';

import { useEffect, useRef } from 'react';
import { getCornerstone } from '@/lib/cornerstone/initCornerstone';
import { placeTouchLoupe } from '@/lib/touchLoupe';

/** Diameter in CSS pixels. */
const SIZE = 120;
const ZOOM = 2;
/** Space between the touch point and the loupe's edge: clears a fingertip. */
const GAP = 40;

/**
 * A round magnifier above the finger while a touch works a tool, so what the
 * finger covers stays visible: where a measurement's end lands, the pixel
 * Pointer HU reads, the edge a window/level drag is judged on. It shows the
 * image as displayed with its measurements, magnified around the touch point,
 * which crosshairs mark. It appears when one finger touches the image and goes
 * when it lifts; a second finger (pinch, pan) puts it away until all fingers lift.
 *
 * Goes inside the positioned box that holds one Cornerstone viewport element
 * and nothing else Cornerstone draws (a stack pane, an MPR plane). Touches on
 * the buttons over the image do not show it. Mouse and pen never do.
 */
export function TouchLoupe() {
  const rootRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLCanvasElement>(null);
  const marksRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    const box = root?.parentElement;
    const image = imageRef.current;
    const marks = marksRef.current;
    const context = image?.getContext('2d');
    if (!root || !box || !image || !marks || !context) return;

    const dpr = window.devicePixelRatio || 1;
    image.width = Math.round(SIZE * dpr);
    image.height = Math.round(SIZE * dpr);

    /** Where the finger is, in client coordinates; null while no single finger is on the image. */
    let finger: { x: number; y: number } | null = null;
    /** A second finger came during this gesture: no loupe until a new one starts. */
    let multiTouch = false;
    let frame = 0;

    const hide = () => {
      finger = null;
      root.hidden = true;
      cancelAnimationFrame(frame);
      frame = 0;
    };

    const draw = () => {
      frame = 0;
      const source = box.querySelector<HTMLCanvasElement>('.viewport-element canvas.cornerstone-canvas');
      if (!finger || !source || source.clientWidth === 0) return hide();
      const side = SIZE / ZOOM;

      // The image, copied from Cornerstone's on-screen canvas: as displayed (window/level, invert).
      const canvasRect = source.getBoundingClientRect();
      const scale = source.width / canvasRect.width;
      context.fillStyle = '#000';
      context.fillRect(0, 0, image.width, image.height);
      context.imageSmoothingEnabled = true;
      context.drawImage(
        source,
        (finger.x - canvasRect.left) * scale - (side * scale) / 2,
        (finger.y - canvasRect.top) * scale - (side * scale) / 2,
        side * scale,
        side * scale,
        0,
        0,
        image.width,
        image.height,
      );

      // The measurements: a copy of Cornerstone's annotation layer, magnified by
      // its viewBox. Its <defs> stay behind; the copy's filters still find them by id.
      const layer = box.querySelector<SVGSVGElement>('.viewport-element svg.svg-layer');
      if (layer) {
        const layerRect = layer.getBoundingClientRect();
        const copies: Node[] = [];
        for (const node of layer.children) if (node.localName !== 'defs') copies.push(node.cloneNode(true));
        marks.replaceChildren(...copies);
        marks.setAttribute(
          'viewBox',
          `${finger.x - layerRect.left - side / 2} ${finger.y - layerRect.top - side / 2} ${side} ${side}`,
        );
      } else {
        marks.replaceChildren();
      }

      const boxRect = box.getBoundingClientRect();
      const at = placeTouchLoupe(
        { x: finger.x - boxRect.left, y: finger.y - boxRect.top },
        box.clientWidth,
        box.clientHeight,
        SIZE,
        GAP,
      );
      root.style.transform = `translate(${at.x}px, ${at.y}px)`;
      root.hidden = false;
    };
    const schedule = () => {
      if (finger && !frame) frame = requestAnimationFrame(draw);
    };
    const follow = (touch: Touch | null) => {
      if (!touch) return;
      finger = { x: touch.clientX, y: touch.clientY };
      schedule();
    };

    const onStart = (event: TouchEvent) => {
      // One finger on the screen begins a new gesture.
      if (event.touches.length === 1) multiTouch = false;
      else {
        multiTouch = true;
        return hide();
      }
      // On the image only, not on the buttons and menus over it.
      if (event.target instanceof Element && event.target.closest('.viewport-element')) follow(event.touches.item(0));
    };
    const onMove = (event: TouchEvent) => {
      if (event.touches.length > 1) multiTouch = true;
      if (multiTouch) return hide();
      if (finger) follow(event.touches.item(0));
    };

    // Capture: Cornerstone's own touch handling must not keep these from the
    // box, and its render events do not bubble.
    const options = { capture: true, passive: true };
    const cornerstone = getCornerstone();
    const rendered = cornerstone
      ? [cornerstone.core.Enums.Events.IMAGE_RENDERED, cornerstone.tools.Enums.Events.ANNOTATION_RENDERED]
      : [];
    box.addEventListener('touchstart', onStart, options);
    box.addEventListener('touchmove', onMove, options);
    box.addEventListener('touchend', hide, options);
    box.addEventListener('touchcancel', hide, options);
    // Scrolling, window/level, zoom and a measurement being drawn change what is under the finger.
    for (const name of rendered) box.addEventListener(name, schedule, true);

    return () => {
      hide();
      box.removeEventListener('touchstart', onStart, options);
      box.removeEventListener('touchmove', onMove, options);
      box.removeEventListener('touchend', hide, options);
      box.removeEventListener('touchcancel', hide, options);
      for (const name of rendered) box.removeEventListener(name, schedule, true);
    };
  }, []);

  return (
    <div
      ref={rootRef}
      hidden
      aria-hidden
      data-testid="touch-loupe"
      className="pointer-events-none absolute top-0 left-0 z-30 overflow-hidden rounded-full border-2 border-accent/80 bg-black shadow-lg shadow-black/60"
      style={{ width: SIZE, height: SIZE }}
    >
      <canvas ref={imageRef} className="absolute inset-0 size-full" />
      <svg ref={marksRef} className="absolute inset-0 size-full" data-testid="touch-loupe-marks" />
      {/* Crosshairs on the touch point, open in the middle so a measurement's handle there shows. */}
      <svg viewBox="0 0 120 120" className="absolute inset-0 size-full text-accent">
        <path d="M60 40v13M60 67v13M40 60h13M67 60h13" stroke="#000" strokeOpacity={0.6} strokeWidth={3.5} />
        <path d="M60 40v13M60 67v13M40 60h13M67 60h13" stroke="currentColor" strokeWidth={1.5} />
      </svg>
    </div>
  );
}
