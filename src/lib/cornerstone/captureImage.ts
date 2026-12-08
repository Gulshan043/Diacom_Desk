import { regionInImage, type CaptureRegion } from './captureRegion';

export interface CaptureOptions {
  /**
   * The pane's text overlay (patient, study, window): its text is drawn onto
   * the image where it shows. Left out by default, so an image carries no
   * identifying text.
   */
  overlay?: HTMLElement | null;
  /**
   * Only this part, in CSS pixels from the viewport's corner. Around an
   * outline the image is white, like the report page it goes on.
   */
  region?: CaptureRegion;
}

/**
 * The image a viewport shows, as a PNG: Cornerstone's image canvas with the
 * measurement layer (an SVG over it) drawn on top, at the canvas's device
 * resolution. The text overlay (patient name, ID, dates) is not part of it
 * unless `options.overlay` is given, so a copied image carries no identifying
 * text; `options.region` crops it.
 */
export async function captureViewportImage(element: HTMLElement, options: CaptureOptions = {}): Promise<Blob> {
  const source = element.querySelector<HTMLCanvasElement>('canvas.cornerstone-canvas');
  if (!source || source.width === 0 || source.height === 0) throw new Error('Nothing is displayed in this viewport.');
  const image = await drawViewport(source, element);
  if (options.overlay) drawOverlayText(image, source, options.overlay);
  const out = options.region ? cropToRegion(image, source, element, options.region) : image;
  return new Promise((resolve, reject) =>
    out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The image could not be encoded.'))), 'image/png'),
  );
}

/** The image canvas with the measurement layer drawn on top, at the canvas's resolution. */
async function drawViewport(source: HTMLCanvasElement, element: HTMLElement): Promise<HTMLCanvasElement> {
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
  return out;
}

/**
 * Draws the overlay's text onto `image` where it shows over the viewport:
 * each line in its own font and colour, with the same dark halo, cut to its
 * box as on screen (long lines end where they are cut off).
 */
function drawOverlayText(image: HTMLCanvasElement, source: HTMLCanvasElement, overlay: HTMLElement): void {
  const context = image.getContext('2d');
  const box = source.getBoundingClientRect();
  if (!context || box.width === 0) return;
  const scale = image.width / box.width;
  // The lines: spans holding text, not other spans.
  for (const line of overlay.querySelectorAll<HTMLElement>('span')) {
    const text = line.textContent?.trim();
    if (!text || line.querySelector('span')) continue;
    const rect = line.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    const style = getComputedStyle(line);
    const halo = 3 * scale;
    context.save();
    context.beginPath();
    context.rect(
      (rect.left - box.left) * scale - halo,
      (rect.top - box.top) * scale - halo,
      rect.width * scale + 2 * halo,
      rect.height * scale + 2 * halo,
    );
    context.clip();
    context.font = `${style.fontStyle} ${style.fontWeight} ${parseFloat(style.fontSize) * scale}px ${style.fontFamily}`;
    context.fillStyle = style.color;
    context.textBaseline = 'middle';
    context.shadowColor = 'rgb(0 0 0 / 0.95)';
    context.shadowBlur = 2 * scale;
    context.shadowOffsetY = scale;
    context.fillText(text, (rect.left - box.left) * scale, (rect.top - box.top + rect.height / 2) * scale);
    context.restore();
  }
}

/** The part of `image` inside `region` (CSS pixels from the viewport element's corner). */
function cropToRegion(
  image: HTMLCanvasElement,
  source: HTMLCanvasElement,
  element: HTMLElement,
  region: CaptureRegion,
): HTMLCanvasElement {
  const box = source.getBoundingClientRect();
  const corner = element.getBoundingClientRect();
  const found = regionInImage(
    region,
    { x: corner.left - box.left, y: corner.top - box.top },
    image.width / box.width,
    image.width,
    image.height,
  );
  if (!found) throw new Error('The area chosen is outside the image.');
  const { outline, box: crop } = found;
  const out = document.createElement('canvas');
  out.width = crop.width;
  out.height = crop.height;
  const context = out.getContext('2d');
  if (!context) throw new Error('The image could not be drawn.');
  if (region.kind === 'outline') {
    context.fillStyle = '#fff';
    context.fillRect(0, 0, out.width, out.height);
    context.beginPath();
    outline.forEach((p, i) => (i === 0 ? context.moveTo(p.x - crop.x, p.y - crop.y) : context.lineTo(p.x - crop.x, p.y - crop.y)));
    context.closePath();
    context.clip();
  }
  context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, crop.width, crop.height);
  return out;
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
