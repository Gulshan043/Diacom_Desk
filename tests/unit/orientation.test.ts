import { describe, expect, it } from 'vitest';
import { directionLabel, orientationLabels } from '@/lib/dicom/orientation';

describe('orientationLabels', () => {
  it('labels a standard axial image (radiological convention)', () => {
    expect(orientationLabels([1, 0, 0, 0, 1, 0])).toEqual({ left: 'R', right: 'L', top: 'A', bottom: 'P' });
  });

  it('labels a coronal image', () => {
    expect(orientationLabels([1, 0, 0, 0, 0, -1])).toEqual({ left: 'R', right: 'L', top: 'H', bottom: 'F' });
  });

  it('labels a sagittal image', () => {
    expect(orientationLabels([0, 1, 0, 0, 0, -1])).toEqual({ left: 'A', right: 'P', top: 'H', bottom: 'F' });
  });

  it('combines letters for oblique images, strongest component first', () => {
    const s = Math.SQRT1_2;
    expect(orientationLabels([1, 0, 0, 0, s, -s])).toMatchObject({ bottom: 'PF', top: 'AH' });
  });

  it('ignores small tilts', () => {
    expect(orientationLabels([1, 0, 0, 0, 0.996, -0.087])).toMatchObject({ bottom: 'P', top: 'A' });
  });

  it('returns null without orientation', () => {
    expect(orientationLabels(null)).toBeNull();
    expect(orientationLabels([0, 0, 0, 0, 0, 0])).toBeNull();
  });
});

describe('directionLabel', () => {
  it('uses LPS letters', () => {
    expect(directionLabel([1, 0, 0])).toBe('L');
    expect(directionLabel([-1, 0, 0])).toBe('R');
    expect(directionLabel([0, 1, 0])).toBe('P');
    expect(directionLabel([0, -1, 0])).toBe('A');
    expect(directionLabel([0, 0, 1])).toBe('H');
    expect(directionLabel([0, 0, -1])).toBe('F');
  });
});
