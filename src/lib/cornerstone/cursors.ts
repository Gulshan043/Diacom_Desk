import type { cursors as CornerstoneCursors } from '@cornerstonejs/tools';

/**
 * Tool cursors that stay visible on any image. Cornerstone draws them as a
 * thin bright-green "+" with a small tool icon and no outline, which is lost
 * on grey and white anatomy. Here every cursor is white with a dark outline,
 * and the "+" leaves a gap so the pixel under the click point stays visible.
 *
 * Only the look changes: the descriptors Cornerstone builds its cursors from
 * are rewritten in place before any cursor is created, so Cornerstone still
 * decides when a cursor is shown, hidden (while dragging a handle) or swapped.
 */

const FILL = '#ffffff';
const OUTLINE = '#09090b';
/** Outline thickness around every stroke and shape, in screen pixels. */
const OUTLINE_PX = 1;
/** Size of the tool icon drawn below-right of the "+" (Cornerstone's default). */
const ICON_PX = 16;

/** The icon is drawn this much smaller than its box, so its outline is not cut off at the edge of the cursor image. */
const ICON_SHRINK = 0.8;

/** The "+" in the 16 × 16 px area around the click point (8, 8): four arms around a clear gap. */
const POINTER = `<path d="M8 1.5V5M8 11V14.5M1.5 8H5M11 8H14.5" fill="none" stroke="${FILL}" stroke-width="1.5" stroke-linecap="round"/>`;

/** Every shape gets a dark rim: the shape's alpha, grown by `radius` and filled dark, under the shape. */
function haloFilter(id: string, radius: number): string {
  return (
    `<defs><filter id="${id}" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">` +
    `<feMorphology in="SourceAlpha" operator="dilate" radius="${radius}" result="spread"/>` +
    `<feFlood flood-color="${OUTLINE}" flood-opacity="0.9"/>` +
    `<feComposite in2="spread" operator="in" result="halo"/>` +
    `<feMerge><feMergeNode in="halo"/><feMergeNode in="SourceGraphic"/></feMerge>` +
    `</filter></defs>`
  );
}

const REWRITTEN = Symbol('dicomDeskCursor');

/** Rewrites Cornerstone's cursor descriptors. Call once, after tools.init() and before any tool is active. */
export function outlineToolCursors(cursors: typeof CornerstoneCursors): void {
  for (const descriptor of Object.values(cursors.CursorSVG)) {
    const marked = descriptor as typeof descriptor & { [REWRITTEN]?: true };
    if (marked[REWRITTEN]) continue;
    marked[REWRITTEN] = true;

    // The icon is drawn in its own viewBox units, scaled down to ICON_PX: the outline must be scaled up to match.
    const { x: width, y: height } = descriptor.viewBox;
    const units = Math.max(width, height, 1) / ICON_PX;
    const [cx, cy] = [width / 2, height / 2];
    descriptor.iconSize = ICON_PX;
    descriptor.iconContent =
      haloFilter('dd-icon-halo', OUTLINE_PX * units) +
      `<g filter="url(#dd-icon-halo)">` +
      `<g transform="translate(${cx} ${cy}) scale(${ICON_SHRINK}) translate(${-cx} ${-cy})">` +
      `${descriptor.iconContent.replaceAll('{{color}}', FILL)}</g></g>`;
    descriptor.mousePointerGroupString =
      haloFilter('dd-pointer-halo', OUTLINE_PX) + `<g filter="url(#dd-pointer-halo)">${POINTER}</g>`;
  }
}
