import { createLucideIcon } from 'lucide-react';

/**
 * Icons for measurement tools that Lucide has none for. Lucide icons, so
 * they size, take the stroke width and follow the text colour like the
 * toolbar's other icons.
 */

/** An ellipse with a hollow handle at each end of its axes, and a "+" for drawing a new one. */
export const EllipseRoiIcon = createLucideIcon('ellipse-roi', [
  // The outline stops at each handle, so the handles stay hollow.
  [
    'path',
    {
      key: 'outline',
      d: 'M15.05 7.4A8.5 6 0 0 1 19.88 10.75M19.88 15.25A8.5 6 0 0 1 15.05 18.6M8.95 18.6A8.5 6 0 0 1 4.12 15.25M4.12 10.75A8.5 6 0 0 1 8.95 7.4',
    },
  ],
  // Thinner than the outline, so their holes still show at toolbar size.
  ['ellipse', { key: 'top', cx: '12', cy: '7', rx: '2.5', ry: '1.7', strokeWidth: '1.3' }],
  ['ellipse', { key: 'right', cx: '20.5', cy: '13', rx: '2.5', ry: '1.7', strokeWidth: '1.3' }],
  ['ellipse', { key: 'bottom', cx: '12', cy: '19', rx: '2.5', ry: '1.7', strokeWidth: '1.3' }],
  ['ellipse', { key: 'left', cx: '3.5', cy: '13', rx: '2.5', ry: '1.7', strokeWidth: '1.3' }],
  ['path', { key: 'plus', d: 'M19.5 2v5M17 4.5h5' }],
]);

/** Cobb angle: two tilted lines (vertebral end plates), and the angle where their perpendiculars meet. */
export const CobbAngleIcon = createLucideIcon('cobb-angle', [
  ['path', { key: 'upper', d: 'M4.58 8.8 9.42 1.2' }],
  ['path', { key: 'lower', d: 'M4.58 15.2 9.42 22.8' }],
  ['path', { key: 'perpendiculars', d: 'M7 5 18 12 7 19' }],
  ['path', { key: 'arc', d: 'M13.78 9.32A5 5 0 0 0 13.78 14.68' }],
]);

/** Bidirectional: a long axis and the shorter axis across it, each between two handles. */
export const BidirectionalIcon = createLucideIcon('bidirectional', [
  ['path', { key: 'long', d: 'M5.6 18.4 18.4 5.6' }],
  ['path', { key: 'short', d: 'M9.6 9.6l4.8 4.8' }],
  ['circle', { key: 'long-start', cx: '4.5', cy: '19.5', r: '1.6' }],
  ['circle', { key: 'long-end', cx: '19.5', cy: '4.5', r: '1.6' }],
  ['circle', { key: 'short-start', cx: '8.5', cy: '8.5', r: '1.6' }],
  ['circle', { key: 'short-end', cx: '15.5', cy: '15.5', r: '1.6' }],
]);

/** A rectangle with a "+" for drawing a new one. */
export const RectangleRoiIcon = createLucideIcon('rectangle-roi', [
  ['rect', { key: 'outline', x: '2.5', y: '4', width: '14', height: '12', rx: '1.5' }],
  ['path', { key: 'plus', d: 'M19.5 17v5M17 19.5h5' }],
]);

/** Height difference: a step, and the vertical distance across it. */
export const HeightDifferenceIcon = createLucideIcon('height-difference', [
  ['path', { key: 'step', d: 'M3 19h7V5h11' }],
  ['path', { key: 'distance', d: 'M17 9v10' }],
  ['path', { key: 'top-arrow', d: 'm15 11 2-2 2 2' }],
  ['path', { key: 'bottom-arrow', d: 'm15 17 2 2 2-2' }],
]);

/** Polyline: points joined by straight lines, left open. */
export const PolylineIcon = createLucideIcon('polyline', [
  ['path', { key: 'line', d: 'M3 18 7 6l5 10 4-8 5 9' }],
]);

/** Goniometry: two arms from a hinge, and the angle between them. */
export const GoniometryIcon = createLucideIcon('goniometry', [
  ['path', { key: 'arms', d: 'M20 19H4l13-13' }],
  ['path', { key: 'arc', d: 'M12 19A8 8 0 0 0 9.66 13.34' }],
  ['circle', { key: 'hinge', cx: '4', cy: '19', r: '1.5' }],
]);

/** Vertebra angle: a vertebral body, its tilted end plate, and the horizontal it is measured from. */
export const VertebraAngleIcon = createLucideIcon('vertebra-angle', [
  ['rect', { key: 'body', x: '4', y: '11', width: '13', height: '9', rx: '2' }],
  ['path', { key: 'end-plate', d: 'M3 9 21 4' }],
  ['path', { key: 'horizontal', d: 'M3 9h18', strokeDasharray: '2 2' }],
]);

/** TT-TG: two parallel lines (through TG and TT) and the distance between them. */
export const TtTgIcon = createLucideIcon('tt-tg', [
  ['path', { key: 'tg', d: 'M5 3v18' }],
  ['path', { key: 'tt', d: 'M19 3v18' }],
  ['path', { key: 'distance', d: 'M5 12h14' }],
  ['path', { key: 'arrows', d: 'm8 9-3 3 3 3M16 9l3 3-3 3' }],
]);

/** Flexpoly: a smooth closed shape bent by its corner points. */
export const FlexpolyIcon = createLucideIcon('flexpoly', [
  ['path', { key: 'shape', d: 'M7 5c4-2 9-2 12 2s1 9-3 11-10 2-12-2-1-9 3-11z' }],
  ['circle', { key: 'top', cx: '12', cy: '3.5', r: '1.4', fill: 'currentColor' }],
  ['circle', { key: 'right', cx: '20.5', cy: '12', r: '1.4', fill: 'currentColor' }],
  ['circle', { key: 'left', cx: '3.5', cy: '13', r: '1.4', fill: 'currentColor' }],
]);
