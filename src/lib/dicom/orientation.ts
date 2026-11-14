import type { Orientation, Vec3 } from '@/types/dicom';

export interface OrientationLabels {
  top: string;
  bottom: string;
  left: string;
  right: string;
}

/**
 * Components smaller than this (cos 75°) are left out of a label, so a slightly
 * tilted axial image reads "L"/"P" rather than "LFH"-style noise.
 */
const COMPONENT_THRESHOLD = 0.25;

/**
 * Patient-direction letters for a vector in the DICOM patient coordinate
 * system (LPS: +x patient Left, +y Posterior, +z Head), strongest first.
 */
export function directionLabel(v: Vec3): string {
  const letters: [number, string][] = [
    [Math.abs(v[0]), v[0] > 0 ? 'L' : 'R'],
    [Math.abs(v[1]), v[1] > 0 ? 'P' : 'A'],
    [Math.abs(v[2]), v[2] > 0 ? 'H' : 'F'],
  ];
  return letters
    .filter(([magnitude]) => magnitude >= COMPONENT_THRESHOLD)
    .sort((a, b) => b[0] - a[0])
    .map(([, letter]) => letter)
    .join('');
}

/**
 * Edge labels for an image shown as stored: columns increase to the right
 * (row direction cosines) and rows increase downward (column cosines).
 */
export function orientationLabels(orientation: Orientation | null): OrientationLabels | null {
  if (!orientation) return null;
  const row: Vec3 = [orientation[0], orientation[1], orientation[2]];
  const column: Vec3 = [orientation[3], orientation[4], orientation[5]];
  const negate = (v: Vec3): Vec3 => [-v[0], -v[1], -v[2]];
  const labels = {
    right: directionLabel(row),
    left: directionLabel(negate(row)),
    bottom: directionLabel(column),
    top: directionLabel(negate(column)),
  };
  return Object.values(labels).every(Boolean) ? labels : null;
}
