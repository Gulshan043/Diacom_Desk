import { describe, expect, it } from 'vitest';
import { summarizeAnnotation, type AnnotationLike } from '@/lib/cornerstone/measurements';

function annotation(toolName: string, stats: Record<string, unknown> | null, uid = 'a1'): AnnotationLike {
  return {
    annotationUID: uid,
    metadata: { toolName, referencedImageId: 'dicomfile:3' },
    data: { cachedStats: stats ? { 'imageId:dicomfile:3': stats } : {} },
  };
}

describe('summarizeAnnotation', () => {
  it('formats a length in millimetres', () => {
    expect(summarizeAnnotation(annotation('Length', { length: 42.345, unit: 'mm' }))).toEqual({
      uid: 'a1',
      tool: 'Length',
      imageId: 'dicomfile:3',
      value: '42.3 mm',
      detail: null,
      selected: false,
    });
  });

  it('falls back to pixels when the image has no calibration', () => {
    expect(summarizeAnnotation(annotation('Length', { length: 120, unit: '' }))?.value).toBe('120.0 px');
  });

  it('formats angles in degrees and marks incomplete angles', () => {
    expect(summarizeAnnotation(annotation('Angle', { angle: 89.96 }))?.value).toBe('90.0°');
    expect(summarizeAnnotation(annotation('Angle', { angle: 'Incomplete Angle' }))?.value).toBe('Incomplete');
    expect(summarizeAnnotation(annotation('Angle', { angle: null }))?.value).toBe('Incomplete');
  });

  it('formats a Cobb angle, and marks it incomplete until both lines are drawn', () => {
    expect(summarizeAnnotation(annotation('CobbAngle', { angle: 23.456 }))).toMatchObject({
      tool: 'CobbAngle',
      value: '23.5°',
      detail: null,
    });
    expect(summarizeAnnotation(annotation('CobbAngle', { angle: null }))?.value).toBe('Incomplete');
  });

  it('formats a bidirectional measurement as long axis × short axis', () => {
    expect(summarizeAnnotation(annotation('Bidirectional', { length: 42.34, width: 18.06, unit: 'mm', widthUnit: 'mm' }))).toMatchObject({
      tool: 'Bidirectional',
      value: '42.3 mm × 18.1 mm',
      detail: null,
    });
    expect(summarizeAnnotation(annotation('Bidirectional', { length: 80, width: 30, unit: '' }))?.value).toBe('80.0 px × 30.0 px');
    expect(summarizeAnnotation(annotation('Bidirectional', { length: null, width: null, unit: null }))?.value).toBe('…');
  });

  it.each(['RectangleROI', 'CircleROI'])('summarises %s statistics like the ellipse', (tool) => {
    const m = summarizeAnnotation(
      annotation(tool, { mean: 67.84, stdDev: 16.4, min: 1, max: 144, area: 511.2, areaUnit: 'mm²', modalityUnit: '' }),
    );
    expect(m).toMatchObject({ tool, value: 'Mean 67.8', detail: 'SD 16.4 · Range 1 to 144 · Area 511 mm²' });
  });

  it('summarises elliptical ROI statistics with modality units', () => {
    const m = summarizeAnnotation(
      annotation('EllipticalROI', {
        mean: -840.24,
        stdDev: 6.12,
        min: -858,
        max: -821,
        area: 1256.6,
        areaUnit: 'mm²',
        modalityUnit: 'HU',
      }),
    );
    expect(m?.value).toBe('Mean -840.2 HU');
    expect(m?.detail).toBe('SD 6.1 · Range -858 to -821 · Area 1,257 mm²');
  });

  it('normalises caret-squared area units and unitless modalities', () => {
    const m = summarizeAnnotation(annotation('EllipticalROI', { mean: 512, area: 100, areaUnit: 'mm^2', modalityUnit: '' }));
    expect(m?.value).toBe('Mean 512.0');
    expect(m?.detail).toBe('Area 100 mm²');
  });

  it('shows a placeholder while statistics are still being computed', () => {
    expect(summarizeAnnotation(annotation('Length', { length: null, unit: null }))?.value).toBe('…');
    expect(summarizeAnnotation(annotation('EllipticalROI', null))).toMatchObject({ value: '…', detail: null });
  });

  it("shows an annotation's text, or … while it is still being asked for", () => {
    const arrow = (label: unknown): AnnotationLike => ({
      annotationUID: 'n1',
      metadata: { toolName: 'ArrowAnnotate', referencedImageId: 'dicomfile:3' },
      data: { label },
    });
    expect(summarizeAnnotation(arrow('Fracture line'))).toEqual({
      uid: 'n1',
      tool: 'ArrowAnnotate',
      imageId: 'dicomfile:3',
      value: 'Fracture line',
      detail: null,
      selected: false,
    });
    expect(summarizeAnnotation(arrow(''))?.value).toBe('…');
    expect(summarizeAnnotation(arrow(undefined))?.value).toBe('…');
  });

  it('passes the selection state through', () => {
    expect(summarizeAnnotation(annotation('Length', { length: 1, unit: 'mm' }), true)?.selected).toBe(true);
  });

  it('ignores tools that are not measurements and annotations without an image', () => {
    expect(summarizeAnnotation(annotation('Crosshairs', { length: 1 }))).toBeNull();
    expect(summarizeAnnotation({ annotationUID: 'x', metadata: { toolName: 'Length' } })).toBeNull();
    expect(summarizeAnnotation({ metadata: { toolName: 'Length', referencedImageId: 'i' } })).toBeNull();
  });

  it('reports a pointer HU value with its pixel position', () => {
    const m = summarizeAnnotation(annotation('Probe', { index: [303, 238, 0], value: -45, modalityUnit: 'HU' }));
    expect(m?.value).toBe('-45.0 HU');
    expect(m?.detail).toBe('Pixel (303, 238)');
  });

  it('shows the first channel for colour pointer values and waits for pending ones', () => {
    const rgb = summarizeAnnotation(annotation('Probe', { index: [1, 2, 0], value: [12, 40, 9], modalityUnit: ['R', 'G', 'B'] }));
    expect(rgb?.value).toBe('12.0 R');
    expect(summarizeAnnotation(annotation('Probe', { index: null, value: null }))?.value).toBe('…');
  });
});
