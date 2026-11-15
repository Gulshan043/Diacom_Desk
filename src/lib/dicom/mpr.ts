import type { DicomInstance, Orientation, Vec3 } from '@/types/dicom';
import { sliceNormal } from './sortInstances';

/**
 * Multiplanar reconstruction (MPR): whether a series can be stacked into a
 * volume and resliced, and the geometry of the reformatted planes. Pure, so
 * the rules are unit tested; Cornerstone does the actual reslicing.
 */

/** Fewer slices than this give reformatted planes too thin to be useful. */
export const MIN_MPR_IMAGES = 5;

/** Normals closer than ~1° count as parallel. */
const PARALLEL_DOT = 0.9998;
/** A gap may differ from the median gap by this fraction before the stack counts as uneven. */
const SPACING_TOLERANCE = 0.1;
/** Positions may drift sideways (off the slice normal) by this many mm in total: more means gantry tilt. */
const MAX_LATERAL_DRIFT_MM = 1;

export type MprEligibility = { ok: true; spacing: number } | { ok: false; reason: string };

export type MprPlane = 'axial' | 'sagittal' | 'coronal';
export const MPR_PLANES: readonly MprPlane[] = ['axial', 'sagittal', 'coronal'];

export const MPR_PLANE_LABELS: Record<MprPlane, string> = {
  axial: 'Axial',
  sagittal: 'Sagittal',
  coronal: 'Coronal',
};

/**
 * Each plane's colour: its pane frame and label, and its crosshair line where
 * it cuts the other two planes, so a line can be matched to its pane.
 */
export const MPR_PLANE_COLORS: Record<MprPlane, string> = {
  axial: '#e8302a',
  sagittal: '#e6d31e',
  coronal: '#1fc935',
};

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? (sorted.at(mid) as number) : ((sorted.at(mid - 1) as number) + (sorted.at(mid) as number)) / 2;
}

const round = (value: number) => Number(value.toFixed(2));

/**
 * Whether the images of one series can be stacked into a volume: enough
 * single-frame slices of the same size, all parallel, at even spacing along
 * their normal and without a gantry tilt. Anything else would reformat into
 * a distorted image, so it is refused with a reason the user can read.
 */
export function mprEligibility(instances: readonly DicomInstance[]): MprEligibility {
  if (instances.length < MIN_MPR_IMAGES) {
    return {
      ok: false,
      reason: `MPR needs at least ${MIN_MPR_IMAGES} slices; this series has ${instances.length}.`,
    };
  }

  const first = instances[0]!.metadata;
  const orientation = first.imageOrientationPatient;
  const normal = orientation ? sliceNormal(orientation) : null;
  if (!normal) {
    return { ok: false, reason: 'The images have no orientation, so they cannot be stacked into a volume.' };
  }

  for (const { metadata } of instances) {
    if (metadata.numberOfFrames > 1) {
      return { ok: false, reason: 'Multi-frame images cannot be reconstructed.' };
    }
    if (!metadata.imagePositionPatient || !metadata.imageOrientationPatient || !metadata.pixelSpacing) {
      return {
        ok: false,
        reason: 'Some images have no position, orientation or pixel spacing, so they cannot be stacked into a volume.',
      };
    }
    if (metadata.rows !== first.rows || metadata.columns !== first.columns) {
      return { ok: false, reason: 'The images are not all the same size.' };
    }
    const n = sliceNormal(metadata.imageOrientationPatient);
    if (!n || Math.abs(dot(n, normal)) < PARALLEL_DOT) {
      return { ok: false, reason: 'The slices are not parallel (for example, a localiser is mixed in).' };
    }
  }

  const positions = instances.map((i) => i.metadata.imagePositionPatient as Vec3);
  const distances = positions.map((p) => dot(p, normal));
  const order = distances.map((d, i) => [d, i] as const).sort((a, b) => a[0] - b[0]);
  const gaps = order.slice(1).map(([d], i) => d - (order.at(i) as readonly [number, number])[0]);

  if (gaps.some((gap) => gap < 1e-3)) {
    return { ok: false, reason: 'Two or more images share a slice position.' };
  }
  const spacing = median(gaps);
  const worst = gaps.reduce((max, gap) => Math.max(max, Math.abs(gap - spacing)), 0);
  if (worst > spacing * SPACING_TOLERANCE) {
    return {
      ok: false,
      reason: `The slice spacing is uneven (${round(Math.min(...gaps))} to ${round(Math.max(...gaps))} mm), so reformatted images would be distorted.`,
    };
  }

  // Positions should march straight along the normal; a sideways drift is a gantry tilt.
  const [, firstIndex] = order.at(0) as readonly [number, number];
  const origin = positions.at(firstIndex) as Vec3;
  const lateral = positions.reduce((max, p) => {
    const offset = sub(p, origin);
    const along = dot(offset, normal);
    const side: Vec3 = [offset[0] - along * normal[0], offset[1] - along * normal[1], offset[2] - along * normal[2]];
    return Math.max(max, Math.hypot(...side));
  }, 0);
  if (lateral > MAX_LATERAL_DRIFT_MM) {
    return { ok: false, reason: 'The slices are shifted sideways (gantry tilt), which this viewer cannot correct.' };
  }

  return { ok: true, spacing: round(spacing) };
}

/**
 * The orientation of a reformatted plane as shown on screen, in the form of
 * Image Orientation (Patient): screen-right direction, then screen-down.
 * Cornerstone's camera gives the up vector and the plane normal; right is
 * up × normal (its MPR presets list the same viewRight).
 */
export function planeOrientation(viewUp: Vec3, viewPlaneNormal: Vec3): Orientation {
  const right = cross(viewUp, viewPlaneNormal);
  return [right[0], right[1], right[2], -viewUp[0], -viewUp[1], -viewUp[2]];
}
