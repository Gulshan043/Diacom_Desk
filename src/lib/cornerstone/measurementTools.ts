import type { AnnotationTool } from '@cornerstonejs/tools';
import { requestAnnotationText } from '@/services/annotationTextService';
import {
  UNKNOWN_GEOMETRY,
  derivedTextLines,
  isDerivedTool,
  rulerTicks,
  type DerivedTool,
  type ImageGeometry,
  type Point,
} from './derivedMeasurements';
import { requireCornerstone } from './imageIds';
import { MEASUREMENT_COLOR } from './measurementStyle';
import type { MeasurementTool } from './toolPlan';

/**
 * How each measurement tool is set up in a tool group. Several are another
 * Cornerstone tool under a name of their own (a "tool instance"), with other
 * settings or with values the app computes (derivedMeasurements.ts):
 *
 * - Pencil: Freehand ROI left open (a freehand line, with its length).
 * - Polyline, Closed Polygon, Flexpoly: Spline ROI with straight segments
 *   (open, double-click to finish; or closed) or a B-spline, a smooth curve
 *   shaped by dragging its corner points.
 * - Flatfoot: Angle (3 points). CTR, Goniometry, TT-TG: Cobb Angle (two lines,
 *   one undo step). Vertebra Angle and Ruler: Length.
 */
export interface ToolSetup {
  /** The Cornerstone tool it is an instance of, if any. */
  parent?: string;
  configuration?: Record<string, unknown>;
}

interface TextData {
  label?: string;
}

/**
 * Annotate's and Text's text, asked in the app's dialog instead of the
 * browser's prompt(). New one: no text (cancel or empty) discards it, as
 * Cornerstone does. Editing (double-click or double-tap on an arrow): no text
 * keeps the old one; Erase or Delete removes it.
 */
function textCallbacks(kind: 'arrow' | 'text') {
  return {
    getTextCallback: (done: (text: string | null) => void) => {
      void requestAnnotationText({ kind, editing: false, initial: '' }).then(done);
    },
    changeTextCallback: (annotation: { data?: TextData }, _event: unknown, done: (text: string) => void) => {
      const current = annotation.data?.label ?? '';
      void requestAnnotationText({ kind, editing: true, initial: current }).then((text) => done(text ?? current));
    },
  };
}

/**
 * The orientation and unit of an image: its rows and columns in world space,
 * and mm when the file has a pixel spacing (Cornerstone otherwise measures in
 * pixels, with a spacing of 1).
 */
export function imageGeometry(imageId: string): ImageGeometry {
  const { metaData } = requireCornerstone().core;
  const plane = metaData.get('imagePlaneModule', imageId) as
    | { rowCosines?: number[]; columnCosines?: number[] }
    | undefined;
  if (!plane) return UNKNOWN_GEOMETRY;
  // Recorded by Cornerstone's metadata only when the file has a pixel spacing.
  const calibrated = Boolean(metaData.get('calibratedPixelSpacing', imageId));
  return {
    row: plane.rowCosines?.length === 3 ? plane.rowCosines : UNKNOWN_GEOMETRY.row,
    column: plane.columnCosines?.length === 3 ? plane.columnCosines : UNKNOWN_GEOMETRY.column,
    unit: calibrated ? 'mm' : 'px',
  };
}

/** Cornerstone's getTextLines for a measurement the app computes. */
function derivedText(tool: DerivedTool) {
  return (data: { handles?: { points?: Point[] }; contour?: { polyline?: Point[] } }, targetId: string) => {
    const points = (tool === 'Polyline' ? data.contour?.polyline : data.handles?.points) ?? [];
    // On a stack viewport the target is "imageId:<the image's id>".
    const geometry = targetId.startsWith('imageId:') ? imageGeometry(targetId.slice('imageId:'.length)) : UNKNOWN_GEOMETRY;
    return derivedTextLines(tool, points, geometry) ?? [];
  };
}

const PARENTS: Partial<Record<MeasurementTool, string>> = {
  Pencil: 'PlanarFreehandROI',
  Polyline: 'SplineROI',
  ClosedPolygon: 'SplineROI',
  Flexpoly: 'SplineROI',
  Flatfoot: 'Angle',
  CTR: 'CobbAngle',
  Goniometry: 'CobbAngle',
  TTTG: 'CobbAngle',
  VertebraAngle: 'Length',
  Ruler: 'Length',
};

/** How `tool` is added to a tool group. */
export function measurementToolSetup(tool: MeasurementTool): ToolSetup {
  const { SplineTypes } = requireCornerstone().tools.SplineROITool;
  const configuration: Record<string, unknown> = {};
  switch (tool) {
    case 'ArrowAnnotate':
      Object.assign(configuration, textCallbacks('arrow'));
      break;
    case 'Label':
      Object.assign(configuration, textCallbacks('text'));
      break;
    case 'PlanarFreehandROI':
      // Always an area: closed however far from the start it ends.
      configuration.allowOpenContours = false;
      break;
    case 'Pencil':
      // Always a line: never closed, even ending at the start.
      configuration.allowOpenContours = true;
      configuration.closeContourProximity = 0;
      break;
    case 'Polyline':
      configuration.allowOpenSplines = true;
      configuration.spline = { type: SplineTypes.Linear };
      break;
    case 'ClosedPolygon':
      configuration.spline = { type: SplineTypes.Linear };
      break;
    case 'Flexpoly':
      configuration.spline = { type: SplineTypes.BSpline };
      break;
    default:
      break;
  }
  if (isDerivedTool(tool)) configuration.getTextLines = derivedText(tool);
  return { parent: PARENTS[tool], configuration };
}

/**
 * Makes the Ruler tool also draw tick marks along each ruler: every 5 units
 * (mm on calibrated images), longer every 10; every 10 only, or none, when
 * they would be closer than 4 pixels on screen.
 */
export function showRulerTicks(tool: AnnotationTool): void {
  const { drawLine } = requireCornerstone().tools.drawing;
  const { state, visibility } = requireCornerstone().tools.annotation;
  // Bound: some tools (the outline tools) define it as a method that uses `this`.
  const render = tool.renderAnnotation.bind(tool);
  tool.renderAnnotation = (enabledElement, svgDrawingHelper) => {
    const rendered: unknown = render(enabledElement, svgDrawingHelper);
    if (!rendered) return rendered;
    const { viewport } = enabledElement;
    const annotations = tool.filterInteractableAnnotationsForElement(
      viewport.element,
      state.getAnnotations(tool.getToolName(), viewport.element) ?? [],
    );
    for (const annotation of annotations ?? []) {
      const uid = annotation.annotationUID;
      const [start, end] = annotation.data.handles?.points ?? [];
      if (!uid || !start || !end || !visibility.isAnnotationVisible(uid)) continue;
      const length = Math.hypot(end[0] - start[0], end[1] - start[1], end[2] - start[2]);
      const [a, b] = [viewport.worldToCanvas(start), viewport.worldToCanvas(end)];
      const onScreen = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!(length > 0) || onScreen < 1) continue;
      const perUnit = onScreen / length;
      const step = perUnit * 5 >= 4 ? 5 : perUnit * 10 >= 4 ? 10 : null;
      if (!step) continue;
      const along = [(b[0] - a[0]) / onScreen, (b[1] - a[1]) / onScreen];
      const across = [-(along[1] ?? 0), along[0] ?? 0];
      rulerTicks(length, step).forEach(({ at, major }, i) => {
        const half = major ? 6 : 3.5;
        const x = a[0] + (along[0] ?? 0) * at * perUnit;
        const y = a[1] + (along[1] ?? 0) * at * perUnit;
        drawLine(
          svgDrawingHelper,
          uid,
          `tick-${i}`,
          [x - (across[0] ?? 0) * half, y - (across[1] ?? 0) * half],
          [x + (across[0] ?? 0) * half, y + (across[1] ?? 0) * half],
          { color: MEASUREMENT_COLOR, width: 1 },
        );
      });
    }
    return rendered;
  };
}

interface SplineStatsRenderer {
  toolGroupId: string;
  configuration: { getTextLines: (data: unknown, targetId: string) => string[] };
  getToolName(): string;
  getTargetId(viewport: unknown): string;
  renderLinkedTextBoxAnnotation(options: Record<string, unknown>): void;
  _renderStats: (
    annotation: { annotationUID?: string; data: { handles: { points: Point[] } } },
    enabledElement: { viewport: { id: string; worldToCanvas: (point: Point) => number[] } },
    svgDrawingHelper: unknown,
  ) => void;
}

/**
 * Cornerstone's Spline ROI draws its values box only for closed outlines, so
 * an open Polyline showed no length on the image. This is its routine for
 * that box (Spline ROI's _renderStats, an instance property), without the
 * closed-only check.
 */
export function showOpenSplineStats(tool: AnnotationTool): void {
  const spline = tool as unknown as SplineStatsRenderer;
  spline._renderStats = (annotation, enabledElement, svgDrawingHelper) => {
    const { viewport } = enabledElement;
    const textLines = spline.configuration.getTextLines(annotation.data, spline.getTargetId(viewport));
    if (textLines.length === 0) return;
    spline.renderLinkedTextBoxAnnotation({
      enabledElement,
      svgDrawingHelper,
      annotation,
      styleSpecifier: {
        toolGroupId: spline.toolGroupId,
        toolName: spline.getToolName(),
        viewportId: viewport.id,
        annotationUID: annotation.annotationUID,
      },
      textLines,
      canvasCoordinates: annotation.data.handles.points.map((point) => viewport.worldToCanvas(point)),
      textBoxUID: 'textBox',
    });
  };
}

interface ClickDrawnTool {
  editData?: { newAnnotation?: boolean } | null;
  doneEditMemo(): void;
  _endCallback: (...args: unknown[]) => void;
}

/**
 * Makes drawing a new outline one undo step. Spline ROI (with Polyline,
 * Closed Polygon and Flexpoly) and Livewire record a step for each point
 * clicked, so after a shape was finished Ctrl+Z only removed its last point
 * and left it unfinished. Here the step recorded as the shape starts stays
 * open until it is finished (their _endCallback, an instance property) or
 * cancelled; later edits to a finished shape are steps as before.
 */
export function oneUndoStepPerShape(tool: AnnotationTool): void {
  const drawn = tool as unknown as ClickDrawnTool;
  const done = drawn.doneEditMemo.bind(drawn);
  const end = drawn._endCallback;
  let ending = false;
  drawn.doneEditMemo = () => {
    // Between the clicks of a new shape.
    if (drawn.editData?.newAnnotation && !ending) return;
    done();
  };
  drawn._endCallback = (...args) => {
    ending = true;
    try {
      end(...args);
    } finally {
      ending = false;
    }
  };
}
