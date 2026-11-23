'use client';

import { useEffect, useRef, useState } from 'react';
import { getCornerstone } from '@/lib/cornerstone/initCornerstone';

/** Loupe edge in CSS pixels: smaller on phones, where it must not cover the image. */
const SIZE = 176;
const PHONE_SIZE = 120;
const ZOOM = 3;

/**
 * A magnified view of the image around the mouse or finger, shown in the
 * corner while the Pointer HU tool is active so the exact pixel being probed
 * is visible (under a finger, the only way to see it).
 * It copies from Cornerstone's on-screen canvas, so it shows the image as
 * displayed (window/level, invert) without the annotation layer.
 */
export function ProbeLoupe({ element }: { element: HTMLDivElement }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // Rendered only in the browser (the viewer is client-only), so matchMedia is safe here.
  const [size] = useState(() => (window.matchMedia('(max-width: 639px)').matches ? PHONE_SIZE : SIZE));

  useEffect(() => {
    const target = canvasRef.current;
    const context = target?.getContext('2d');
    if (!target || !context) return;

    const dpr = window.devicePixelRatio || 1;
    target.width = Math.round(size * dpr);
    target.height = Math.round(size * dpr);

    // Start on the centre of the image until the pointer moves.
    let point = { x: element.clientWidth / 2, y: element.clientHeight / 2 };
    let frame = 0;

    const draw = () => {
      frame = 0;
      const source = element.querySelector<HTMLCanvasElement>('canvas.cornerstone-canvas');
      const { width, height } = target;
      context.fillStyle = '#000';
      context.fillRect(0, 0, width, height);
      if (source && source.clientWidth > 0) {
        const scale = source.width / source.clientWidth;
        const side = (size / ZOOM) * scale;
        context.imageSmoothingEnabled = true;
        context.drawImage(source, point.x * scale - side / 2, point.y * scale - side / 2, side, side, 0, 0, width, height);
      }
      // Marks the probed pixel.
      context.beginPath();
      context.arc(width / 2, height / 2, 3.5 * dpr, 0, Math.PI * 2);
      context.fillStyle = '#38bdf8';
      context.fill();
      context.lineWidth = dpr;
      context.strokeStyle = '#000';
      context.stroke();
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    // Pointer events cover the mouse and touch (a tap moves the loupe too).
    const onMove = (event: PointerEvent) => {
      const rect = element.getBoundingClientRect();
      point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      schedule();
    };

    // Redraw after every render too: scrolling, window/level and zoom change the pixels.
    const renderedEvent = getCornerstone()?.core.Enums.Events.IMAGE_RENDERED;
    element.addEventListener('pointermove', onMove);
    element.addEventListener('pointerdown', onMove);
    if (renderedEvent) element.addEventListener(renderedEvent, schedule);
    schedule();

    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener('pointermove', onMove);
      element.removeEventListener('pointerdown', onMove);
      if (renderedEvent) element.removeEventListener(renderedEvent, schedule);
    };
  }, [element, size]);

  return (
    <div
      aria-hidden
      data-testid="probe-loupe"
      className="pointer-events-none absolute right-3 bottom-20 overflow-hidden rounded-sm border border-accent/70 bg-black shadow-lg max-sm:right-2 max-sm:bottom-24"
      style={{ width: size, height: size }}
    >
      <canvas ref={canvasRef} className="size-full" />
      <span className="absolute top-1 left-1.5 text-[10px] font-medium text-accent/90">×{ZOOM}</span>
    </div>
  );
}
