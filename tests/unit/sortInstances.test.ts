import { describe, expect, it } from 'vitest';
import { sliceNormal, sortSeriesInstances } from '@/lib/dicom/sortInstances';
import type { DicomInstance, Orientation } from '@/types/dicom';
import { makeInstance } from '../support/instances';

const order = (instances: DicomInstance[]) => sortSeriesInstances(instances).instances.map((i) => i.id);

describe('sliceNormal', () => {
  it('is row × column: +z for axial, +y for coronal, -x for sagittal', () => {
    // Map through `+ 0` so -0 compares equal to 0.
    const normal = (o: Orientation) => sliceNormal(o)?.map((v) => v + 0);
    expect(normal([1, 0, 0, 0, 1, 0])).toEqual([0, 0, 1]);
    expect(normal([1, 0, 0, 0, 0, -1])).toEqual([0, 1, 0]);
    expect(normal([0, 1, 0, 0, 0, -1])).toEqual([-1, 0, 0]);
  });

  it('returns null for degenerate orientations', () => {
    expect(sliceNormal([0, 0, 0, 0, 0, 0])).toBeNull();
    expect(sliceNormal([1, 0, 0, 1, 0, 0])).toBeNull();
  });
});

describe('sortSeriesInstances', () => {
  it('orders by position along the normal, regardless of input order', () => {
    const slices = [3, 1, 4, 0, 2].map((z) =>
      makeInstance({ sopInstanceUID: `z${z}`, imagePositionPatient: [0, 0, z * 2.5], instanceNumber: z + 1 }),
    );
    const result = sortSeriesInstances(slices);
    expect(result.method).toBe('position');
    expect(result.instances.map((i) => i.id)).toEqual(['z0', 'z1', 'z2', 'z3', 'z4']);
  });

  it('follows instance numbering direction when numbers run against position', () => {
    // Instance 1 is the most superior slice (largest z).
    const slices = [0, 1, 2, 3].map((n) =>
      makeInstance({ sopInstanceUID: `n${n + 1}`, instanceNumber: n + 1, imagePositionPatient: [0, 0, (3 - n) * 5] }),
    );
    expect(order(slices.reverse())).toEqual(['n1', 'n2', 'n3', 'n4']);
  });

  it('lets geometry override wrong instance numbers between the ends', () => {
    // Numbers 1..4, but the file numbered 3 is actually the second slice.
    const slices = [
      makeInstance({ sopInstanceUID: 'a', instanceNumber: 1, imagePositionPatient: [0, 0, 0] }),
      makeInstance({ sopInstanceUID: 'b', instanceNumber: 2, imagePositionPatient: [0, 0, 2] }),
      makeInstance({ sopInstanceUID: 'c', instanceNumber: 3, imagePositionPatient: [0, 0, 1] }),
      makeInstance({ sopInstanceUID: 'd', instanceNumber: 4, imagePositionPatient: [0, 0, 3] }),
    ];
    expect(order(slices)).toEqual(['a', 'c', 'b', 'd']);
  });

  it('projects positions onto the normal for oblique stacks', () => {
    const s = Math.SQRT1_2;
    const oblique: Orientation = [1, 0, 0, 0, s, -s]; // normal = (0, s, s)
    const slices = [2, 0, 1].map((k) =>
      makeInstance({
        sopInstanceUID: `o${k}`,
        imageOrientationPatient: oblique,
        imagePositionPatient: [10, k * s * 3, k * s * 3],
        instanceNumber: null,
      }),
    );
    expect(order(slices)).toEqual(['o0', 'o1', 'o2']);
  });

  it('breaks position ties by instance number', () => {
    const slices = [
      makeInstance({ sopInstanceUID: 'echo2', instanceNumber: 2, imagePositionPatient: [0, 0, 0] }),
      makeInstance({ sopInstanceUID: 'echo1', instanceNumber: 1, imagePositionPatient: [0, 0, 0] }),
    ];
    expect(order(slices)).toEqual(['echo1', 'echo2']);
  });

  it('falls back to instance number when orientations are not parallel', () => {
    const slices = [
      makeInstance({ sopInstanceUID: 'axial2', instanceNumber: 3, imagePositionPatient: [0, 0, 5] }),
      makeInstance({ sopInstanceUID: 'scout', instanceNumber: 1, imageOrientationPatient: [1, 0, 0, 0, 0, -1] }),
      makeInstance({ sopInstanceUID: 'axial1', instanceNumber: 2, imagePositionPatient: [0, 0, 0] }),
    ];
    const result = sortSeriesInstances(slices);
    expect(result.method).toBe('instance-number');
    expect(result.instances.map((i) => i.id)).toEqual(['scout', 'axial1', 'axial2']);
  });

  it('falls back to instance number when any position is missing, keeping unnumbered images last', () => {
    const slices = [
      makeInstance({ sopInstanceUID: 'none', instanceNumber: null, imagePositionPatient: null }),
      makeInstance({ sopInstanceUID: 'two', instanceNumber: 2 }),
      makeInstance({ sopInstanceUID: 'one', instanceNumber: 1 }),
    ];
    const result = sortSeriesInstances(slices);
    expect(result.method).toBe('instance-number');
    expect(result.instances.map((i) => i.id)).toEqual(['one', 'two', 'none']);
  });

  it('falls back to natural file-name order when there is nothing else', () => {
    const slices = ['IM10', 'IM2', 'IM1'].map((name) =>
      makeInstance({ sopInstanceUID: name, instanceNumber: null, imagePositionPatient: null }, { fileName: name }),
    );
    const result = sortSeriesInstances(slices);
    expect(result.method).toBe('file-name');
    expect(result.instances.map((i) => i.id)).toEqual(['IM1', 'IM2', 'IM10']);
  });

  it('does not mutate its input', () => {
    const slices = [makeInstance({ imagePositionPatient: [0, 0, 1] }), makeInstance({ imagePositionPatient: [0, 0, 0] })];
    const before = slices.map((i) => i.id);
    sortSeriesInstances(slices);
    expect(slices.map((i) => i.id)).toEqual(before);
  });
});
