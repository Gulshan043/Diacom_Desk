/**
 * The image a viewport shows, as a PNG: Cornerstone's image canvas with the
 * measurement layer (an SVG over it) drawn on top, at the canvas's device
 * resolution. The text overlay (patient name, ID, dates) is not part of it,
 * so a copied image carries no identifying text.
 */
export async function captureViewportImage(element: HTMLElement): Promise<Blob> {
  const source = element.querySelector<HTMLCanvasElement>('canvas.cornerstone-canvas');
  if (!source || source.width === 0 || source.height === 0) throw new Error('Nothing is displayed in this viewport.');

  const out = document.createElement('canvas');
  out.width = source.width;
  out.height = source.height;
  const context = out.getContext('2d');
  if (!context) throw new Error('The image could not be drawn.');
  context.fillStyle = '#000';
  context.fillRect(0, 0, out.width, out.height);
  context.drawImage(source, 0, 0);

  const svg = element.querySelector<SVGSVGElement>('svg.svg-layer');
  if (svg && svg.childElementCount > 0) {
    // Rasterise the measurement layer at the canvas size (it is laid out in CSS pixels).
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(source.clientWidth));
    clone.setAttribute('height', String(source.clientHeight));
    clone.setAttribute('viewBox', `0 0 ${source.clientWidth} ${source.clientHeight}`);
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
    try {
      const layer = new Image();
      layer.src = url;
      await layer.decode();
      context.drawImage(layer, 0, 0, out.width, out.height);
    } catch {
      // Without its measurements the image is still worth copying.
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  return new Promise((resolve, reject) =>
    out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The image could not be encoded.'))), 'image/png'),
  );
}

/** True when the browser can put an image on the clipboard. */
export function canCopyImages(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function'
  );
}

/**
 * Copies the viewport's image to the clipboard. Call from a click: the
 * ClipboardItem gets the capture as a promise, so the browser still sees
 * the click when the image is ready.
 */
export async function copyViewportImage(element: HTMLElement): Promise<void> {
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': captureViewportImage(element) })]);
}
