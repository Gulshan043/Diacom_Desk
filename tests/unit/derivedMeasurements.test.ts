import { describe, expect, it } from 'vitest';
import {
  UNKNOWN_GEOMETRY,
  derivedTextLines,
  pathLength,
  rulerTicks,
  type ImageGeometry,
} from '@/lib/cornerstone/derivedMeasurements';
import { summarizeAnnotation } from '@/lib/cornerstone/measurements';

const MM: ImageGeometry = { ...UNKNOWN_GEOMETRY, unit: 'mm' };

describe('derivedTextLines', () => {
  it('Flatfoot: the arch angle at the middle point and its height above the base line', () => {
    // Base 80 mm long, the middle point 30 mm above its centre: 2·atan(40/30) = 106.3°.
    const lines = derivedTextLines('Flatfoot', [[0, 0, 0], [40, -30, 0], [80, 0, 0]], MM);
    expect(lines).toEqual(['Arch angle 106.3°', 'Arch height 30.0 mm']);
  });

  it('CTR: heart width over chest width', () => {
    const lines = derivedTextLines('CTR', [[0, 0, 0], [130, 0, 0], [-20, 10, 0], [240, 10, 0]], MM);
    expect(lines).toEqual(['CTR 0.50 (50%)', 'Heart 130.0 mm', 'Thorax 260.0 mm']);
  });

  it('Goniometry: the angle between two lines that need not meet, and its supplement', () => {
    expect(derivedTextLines('Goniometry', [[0, 0, 0], [10, 0, 0], [50, 50, 0], [60, 60, 0]], MM)).toEqual([
      '45.0° (135.0°)',
    ]);
  });

  it('TT-TG: the TG-to-TT offset measured along the condylar line', () => {
    // Condylar line along x; TT is 15 mm lateral and 40 mm anterior of TG.
    expect(derivedTextLines('TTTG', [[0, 0, 0], [100, 0, 0], [50, -20, 0], [65, -60, 0]], MM)).toEqual([
      'TT-TG 15.0 mm',
    ]);
  });

  it("Vertebra angle: the line's tilt from the image rows, whichever way it is drawn", () => {
    expect(derivedTextLines('VertebraAngle', [[0, 0, 0], [10, 10, 0]], MM)).toEqual(['Tilt 45.0°']);
    expect(derivedTextLines('VertebraAngle', [[10, 10, 0], [0, 0, 0]], MM)).toEqual(['Tilt 45.0°']);
    // On a sagittal image the rows run along y and the columns along z.
    const sagittal: ImageGeometry = { row: [0, 1, 0], column: [0, 0, -1], unit: 'mm' };
    expect(derivedTextLines('VertebraAngle', [[0, 0, 0], [0, 10, 0]], sagittal)).toEqual(['Tilt 0.0°']);
  });

  it('Ruler and Polyline: lengths, in px without a pixel spacing', () => {
    expect(derivedTextLines('Ruler', [[0, 0, 0], [30, 40, 0]], UNKNOWN_GEOMETRY)).toEqual(['50.0 px']);
    expect(derivedTextLines('Polyline', [[0, 0, 0], [3, 4, 0], [3, 10, 0]], MM)).toEqual(['11.0 mm']);
    expect(pathLength([[0, 0, 0], [3, 4, 0], [3, 10, 0]])).toBe(11);
  });

  it('has no value until every point is placed, or when the points coincide', () => {
    expect(derivedTextLines('Flatfoot', [[0, 0, 0], [1, 1, 0]], MM)).toBeNull();
    expect(derivedTextLines('CTR', [[0, 0, 0], [1, 0, 0]], MM)).toBeNull();
    expect(derivedTextLines('CTR', [[0, 0, 0], [1, 0, 0], [5, 5, 0], [5, 5, 0]], MM)).toBeNull();
    expect(derivedTextLines('VertebraAngle', [[1, 1, 0], [1, 1, 0]], MM)).toBeNull();
  });
});

describe('rulerTicks', () => {
  it('ticks every 5 units, major every 10, up to the end', () => {
    expect(rulerTicks(23)).toEqual([
      { at: 0, major: true },
      { at: 5, major: false },
      { at: 10, major: true },
      { at: 15, major: false },
      { at: 20, major: true },
    ]);
    expect(rulerTicks(20, 10).map((t) => t.at)).toEqual([0, 10, 20]);
    expect(rulerTicks(0)).toEqual([]);
  });
});

describe('summarizeAnnotation for the Measurement menu tools', () => {
  const annotation = (toolName: string, data: object) => ({
    annotationUID: 'm1',
    metadata: { toolName, referencedImageId: 'dicomfile:1' },
    data,
  });

  it('lists derived measurements with their first line as the value', () => {
    const ctr = summarizeAnnotation(
      annotation('CTR', { handles: { points: [[0, 0, 0], [130, 0, 0], [-20, 10, 0], [240, 10, 0]] } }),
      false,
      MM,
    );
    expect(ctr).toMatchObject({ tool: 'CTR', value: 'CTR 0.50 (50%)', detail: 'Heart 130.0 mm · Thorax 260.0 mm' });
    expect(summarizeAnnotation(annotation('TTTG', { handles: { points: [[0, 0, 0]] } }))?.value).toBe('Incomplete');
  });

  it("measures a polyline along its outline, not its clicked points", () => {
    const polyline = annotation('Polyline', { handles: { points: [[0, 0, 0]] }, contour: { polyline: [[0, 0, 0], [0, 7, 0]] } });
    expect(summarizeAnnotation(polyline, false, MM)?.value).toBe('7.0 mm');
  });

  it('lists outline areas, pencil lengths, heights and text', () => {
    const stats = (s: object) => ({ cachedStats: { 'imageId:dicomfile:1': s } });
    expect(summarizeAnnotation(annotation('SplineROI', stats({ area: 668.2, areaUnit: 'mm²' })))?.value).toBe('Area 668 mm²');
    const freehand = summarizeAnnotation(
      annotation('PlanarFreehandROI', stats({ area: 712, mean: 6.1, stdDev: 3.5, min: 0, max: 12, perimeter: 101.3, unit: 'mm', areaUnit: 'mm²', modalityUnit: '' })),
    );
    expect(freehand).toMatchObject({ value: 'Mean 6.1', detail: 'SD 3.5 · Range 0 to 12 · Area 712 mm² · Perimeter 101.3 mm' });
    expect(summarizeAnnotation(annotation('Pencil', stats({ length: 56.84, unit: 'mm' })))?.value).toBe('56.8 mm');
    expect(summarizeAnnotation(annotation('Height', stats({ height: 25.1, unit: 'mm' })))?.value).toBe('25.1 mm');
    expect(summarizeAnnotation(annotation('Label', { label: 'Test label' }))?.value).toBe('Test label');
  });
});
