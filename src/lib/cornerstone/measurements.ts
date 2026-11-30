import { UNKNOWN_GEOMETRY, derivedTextLines, isDerivedTool, type ImageGeometry, type Point } from './derivedMeasurements';
import { isMeasurementTool, type MeasurementTool } from './toolPlan';

/** A measurement as the UI shows it. Plain data derived from a Cornerstone annotation. */
export interface Measurement {
  uid: string;
  tool: MeasurementTool;
  imageId: string;
  /** Headline value, e.g. "42.3 mm" or "88.4°". */
  value: string;
  /** Secondary statistics, e.g. "Mean -840.2 HU · SD 6.1 · Area 1,256 mm²". */
  detail: string | null;
  selected: boolean;
}

/** The parts of a Cornerstone annotation this module reads. */
export interface AnnotationLike {
  annotationUID?: string;
  metadata: { toolName: string; referencedImageId?: string };
  data?: {
    cachedStats?: Record<string, Record<string, unknown> | undefined>;
    /** Annotate's and Text's text. */
    label?: unknown;
    handles?: { points?: Point[] };
    /** Contour tools (splines, freehand, livewire): the outline drawn. */
    contour?: { polyline?: Point[] };
  };
}

export const MEASUREMENT_LABELS: Record<MeasurementTool, string> = {
  Length: 'Length',
  Angle: 'Angle',
  CobbAngle: 'Cobb angle',
  Bidirectional: 'Bidirectional',
  EllipticalROI: 'Ellipse ROI',
  RectangleROI: 'Rectangle ROI',
  CircleROI: 'Circle ROI',
  Probe: 'Pointer HU',
  ArrowAnnotate: 'Annotation',
  PlanarFreehandROI: 'Freehand ROI',
  SplineROI: 'Spline ROI',
  LivewireContour: 'Livewire ROI',
  Height: 'Height difference',
  Label: 'Text',
  Pencil: 'Pencil',
  Polyline: 'Polyline',
  Flatfoot: 'Flatfoot',
  CTR: 'Cardiothoracic ratio',
  Goniometry: 'Goniometry',
  VertebraAngle: 'Vertebra angle',
  TTTG: 'TT-TG distance',
  Ruler: 'Ruler',
  ClosedPolygon: 'Closed polygon',
  Flexpoly: 'Flexpoly',
};

const asNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const asText = (value: unknown): string => (typeof value === 'string' ? value : '');

const decimal = (value: number, digits = 1) =>
  value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** Cornerstone may write squared units as "mm^2". */
function unitText(unit: string): string {
  return unit.replace('^2', '²');
}

function withUnit(value: number, unit: string, digits = 1): string {
  const u = unitText(unit);
  return u ? `${decimal(value, digits)} ${u}` : decimal(value, digits);
}

/**
 * Turns a Cornerstone annotation into a display measurement. Returns null for
 * other tools and for annotations without an image (none are created here).
 * Values still being computed read as "…". `geometry` is the image's, for the
 * measurements the app computes itself (derivedMeasurements.ts).
 */
export function summarizeAnnotation(
  annotation: AnnotationLike,
  selected = false,
  geometry: ImageGeometry = UNKNOWN_GEOMETRY,
): Measurement | null {
  const tool = annotation.metadata.toolName;
  const { annotationUID: uid } = annotation;
  const imageId = annotation.metadata.referencedImageId;
  if (!isMeasurementTool(tool) || !uid || !imageId) return null;

  const stats = Object.values(annotation.data?.cachedStats ?? {}).find(Boolean) ?? {};
  let value = '…';
  let detail: string | null = null;

  if (isDerivedTool(tool)) {
    // A polyline's points are its outline; the others' are their handles.
    const points = (tool === 'Polyline' ? annotation.data?.contour?.polyline : annotation.data?.handles?.points) ?? [];
    const lines = derivedTextLines(tool, points, geometry);
    value = lines?.[0] ?? 'Incomplete';
    detail = lines && lines.length > 1 ? lines.slice(1).join(' · ') : null;
  } else if (tool === 'ArrowAnnotate' || tool === 'Label') {
    // The text is asked for once the arrow is drawn; until then it has none.
    value = asText(annotation.data?.label) || '…';
  } else if (tool === 'Length' || tool === 'Pencil') {
    const length = asNumber(stats.length);
    if (length !== null) value = withUnit(length, asText(stats.unit) || 'px');
  } else if (tool === 'Angle' || tool === 'CobbAngle') {
    // Cornerstone reports no angle until all the points are placed (3, or the Cobb angle's 4).
    const angle = asNumber(stats.angle);
    value = angle !== null ? `${decimal(angle)}°` : 'Incomplete';
  } else if (tool === 'Height') {
    const height = asNumber(stats.height);
    if (height !== null) value = withUnit(height, asText(stats.unit) || 'px');
  } else if (tool === 'Bidirectional') {
    // The long axis, then the widest width across it.
    const length = asNumber(stats.length);
    const width = asNumber(stats.width);
    const unit = asText(stats.unit) || 'px';
    if (length !== null && width !== null) {
      value = `${withUnit(length, unit)} × ${withUnit(width, asText(stats.widthUnit) || unit)}`;
    }
  } else if (tool === 'Probe') {
    // Colour images report one value per channel; show the first.
    const raw = Array.isArray(stats.value) ? stats.value[0] : stats.value;
    const unit = Array.isArray(stats.modalityUnit) ? stats.modalityUnit[0] : stats.modalityUnit;
    const pixelValue = asNumber(raw);
    if (pixelValue !== null) value = withUnit(pixelValue, asText(unit));
    const index = Array.isArray(stats.index) ? stats.index.map(asNumber) : [];
    if (index.length >= 2 && index[0] !== null && index[1] !== null) {
      detail = `Pixel (${index[0]}, ${index[1]})`;
    }
  } else {
    // Areas (ellipse, rectangle, circle, freehand, splines, livewire): pixel
    // statistics inside the shape, or only its area for the outline tools.
    const area = asNumber(stats.area);
    const perimeter = asNumber(stats.perimeter);
    const mean = asNumber(stats.mean);
    const stdDev = asNumber(stats.stdDev);
    const min = asNumber(stats.min);
    const max = asNumber(stats.max);
    const modalityUnit = asText(stats.modalityUnit);
    const areaText = area !== null && `Area ${withUnit(area, asText(stats.areaUnit) || 'px²', 0)}`;
    if (mean !== null) value = `Mean ${withUnit(mean, modalityUnit)}`;
    else if (areaText) value = areaText;
    const parts = [
      stdDev !== null && `SD ${decimal(stdDev)}`,
      min !== null && max !== null && `Range ${decimal(min, 0)} to ${decimal(max, 0)}`,
      mean !== null && areaText,
      perimeter !== null && `Perimeter ${withUnit(perimeter, asText(stats.unit) || 'px')}`,
    ].filter(Boolean);
    detail = parts.length > 0 ? parts.join(' · ') : null;
  }

  return { uid, tool, imageId, value, detail, selected };
}
