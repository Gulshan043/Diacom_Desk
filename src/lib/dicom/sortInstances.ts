import type { DicomInstance, Orientation, SliceSortMethod, Vec3 } from '@/types/dicom';

/** Slices whose normals differ by more than ~8° are not treated as one stack. */
const PARALLEL_TOLERANCE = 0.99;

function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function normalize(v: Vec3): Vec3 | null {
  const length = Math.hypot(v[0], v[1], v[2]);
  return length > 1e-6 ? [v[0] / length, v[1] / length, v[2] / length] : null;
}

/** Unit normal of an image plane: row direction × column direction. */
export function sliceNormal(orientation: Orientation): Vec3 | null {
  const row: Vec3 = [orientation[0], orientation[1], orientation[2]];
  const column: Vec3 = [orientation[3], orientation[4], orientation[5]];
  return normalize(cross(row, column));
}

const byFileName = (a: DicomInstance, b: DicomInstance) =>
  (a.relativePath ?? a.fileName).localeCompare(b.relativePath ?? b.fileName, 'en', { numeric: true });

/** Ascending Instance Number; missing numbers last; then file name. */
function compareInstanceNumber(a: DicomInstance, b: DicomInstance): number {
  const na = a.metadata.instanceNumber;
  const nb = b.metadata.instanceNumber;
  if (na !== null && nb !== null && na !== nb) return na - nb;
  if (na === null && nb !== null) return 1;
  if (na !== null && nb === null) return -1;
  return byFileName(a, b);
}

/**
 * Orders the images of one series for stack display.
 *
 * When every image has a position and orientation, and all orientations are
 * parallel, images are ordered by their distance along the slice normal.
 * The direction of travel follows Instance Number where available, so the
 * first image is the one the modality numbered first; geometry decides the
 * order in between, which fixes missing, duplicated or shuffled numbers.
 *
 * Otherwise (localisers mixed in, oblique reformats, missing geometry) the
 * order falls back to Instance Number, then file name.
 */
export function sortSeriesInstances(instances: readonly DicomInstance[]): {
  instances: DicomInstance[];
  method: SliceSortMethod;
} {
  const items = [...instances];
  const normal = geometryNormal(items);

  if (normal) {
    const distance = new Map(items.map((i) => [i.id, dot(i.metadata.imagePositionPatient as Vec3, normal)]));
    items.sort((a, b) => (distance.get(a.id) as number) - (distance.get(b.id) as number) || compareInstanceNumber(a, b));
    if (instanceNumbersDescend(items)) items.reverse();
    return { instances: items, method: 'position' };
  }

  if (items.some((i) => i.metadata.instanceNumber !== null)) {
    return { instances: items.sort(compareInstanceNumber), method: 'instance-number' };
  }
  return { instances: items.sort(byFileName), method: 'file-name' };
}

/** The shared slice normal, or null if geometry is missing or not parallel. */
function geometryNormal(items: readonly DicomInstance[]): Vec3 | null {
  let reference: Vec3 | null = null;
  for (const { metadata } of items) {
    if (!metadata.imagePositionPatient || !metadata.imageOrientationPatient) return null;
    const normal = sliceNormal(metadata.imageOrientationPatient);
    if (!normal) return null;
    if (!reference) reference = normal;
    else if (Math.abs(dot(reference, normal)) < PARALLEL_TOLERANCE) return null;
  }
  return reference;
}

/** True when, along the sorted order, Instance Numbers mostly decrease. */
function instanceNumbersDescend(sorted: readonly DicomInstance[]): boolean {
  let increasing = 0;
  let decreasing = 0;
  for (let i = 1; i < sorted.length; i++) {
    const previous = sorted[i - 1]?.metadata.instanceNumber;
    const current = sorted[i]?.metadata.instanceNumber;
    if (previous === null || previous === undefined || current === null || current === undefined) continue;
    if (current > previous) increasing++;
    else if (current < previous) decreasing++;
  }
  return decreasing > increasing;
}
