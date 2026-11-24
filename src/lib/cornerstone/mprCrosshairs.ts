import type { Types } from '@cornerstonejs/core';
import type { Types as ToolTypes } from '@cornerstonejs/tools';
import { requireCornerstone } from './imageIds';

/** Cornerstone's CrosshairsTool operations (not exported by the package). */
const OPERATION = { DRAG: 1, ROTATE: 2 } as const;

/** Each reference line reaches this fraction of the pane's smaller side from the centre, both ways. */
const LINE_REACH = 0.15;
const MIN_REACH_PX = 36;
const MAX_REACH_PX = 140;
const LINE_WIDTH = 2;
const LINE_WIDTH_ACTIVE = 3;
const HANDLE_RADIUS = 4;
/** Half the size of the "+" drawn where the planes cross, in px. */
const CENTER_MARK = 7;
export const CROSSHAIRS_CENTER_COLOR = 'rgb(34, 211, 238)';

/**
 * One entry of the tool's rotation points: the handle in world space, the
 * viewport whose plane the line shows, and the line segment it belongs to
 * (canvas start, canvas end).
 */
type RotationPoint = [Types.Point3, Types.IViewport, Types.Point2, Types.Point2];

/** The parts of a Crosshairs annotation used here (the package does not export its type). */
type CrosshairsAnnotation = ToolTypes.Annotation & {
  data: {
    handles: { rotationPoints: RotationPoint[]; activeOperation: number | null };
    activeViewportIds: string[];
  };
};

/** An SVG helper that draws nothing: the base class only computes geometry through it. */
function silentHelper(helper: ToolTypes.SVGDrawingHelper): ToolTypes.SVGDrawingHelper {
  return {
    ...helper,
    getSvgNode: () => undefined as unknown as SVGGElement,
    appendNode: () => undefined,
    setNodeTouched: () => undefined,
    clearUntouched: () => undefined,
  };
}

let crosshairsToolClass: typeof import('@cornerstonejs/tools').CrosshairsTool | null = null;

/**
 * Cornerstone's CrosshairsTool (registered under the same name, "Crosshairs")
 * drawn the way MPR workstations show it: each plane's reference line is a
 * short segment centred on the crossing point rather than a line across the
 * whole pane, with a "+" marking the centre and rotation handles at the ends
 * of the segments while the pointer is over the pane.
 *
 * The base class runs in its minimal mode, which shortens the lines and
 * limits dragging to what is drawn, but also drops rotation; rotation is
 * restored here, with the handles moved to the ends of the segments. The base
 * class still computes all geometry and hit-testing; only drawing is replaced.
 */
export function mprCrosshairsTool(): typeof import('@cornerstonejs/tools').CrosshairsTool {
  if (crosshairsToolClass) return crosshairsToolClass;
  const { CrosshairsTool, drawing, state, utilities } = requireCornerstone().tools;

  class MprCrosshairsTool extends CrosshairsTool {
    /** The viewport under the pointer: it shows the rotation handles. */
    private hoveredViewportId: string | null = null;
    private readonly watchedElements = new WeakSet<HTMLDivElement>();

    constructor(...args: ConstructorParameters<typeof CrosshairsTool>) {
      super(...args);
      this.configuration.minimal = { enabled: true, lineLengthInPx: 80 };
      this.configuration.referenceLinesCenterGapRadius = 0;
      this.configuration.referenceLinesCenterGapRatio = null;

      // On a touch device Cornerstone leaves "interacting with a tool" off while a reference line is
      // dragged, so the tool holding the left button (Window/Level) took the same finger's drag too
      // and the image's window changed with every crosshair move. The line owns the drag.
      const activateModify = this._activateModify;
      this._activateModify = (element, evt) => {
        activateModify(element, evt);
        state.isInteractingWithTool = true;
      };

      const computeGeometry = this.renderAnnotation;
      this.renderAnnotation = (enabledElement, svgDrawingHelper) => {
        const { viewport } = enabledElement;
        const side = Math.min(viewport.element.clientWidth, viewport.element.clientHeight);
        this.configuration.minimal.lineLengthInPx = Math.min(
          MAX_REACH_PX,
          Math.max(MIN_REACH_PX, Math.round(side * LINE_REACH)),
        );
        const rendered = computeGeometry(enabledElement, silentHelper(svgDrawingHelper));
        if (!rendered) return false;
        const annotation = this.filterInteractableAnnotationsForElement(
          viewport.element,
          this._getAnnotations(enabledElement),
        )[0] as CrosshairsAnnotation | undefined;
        if (!annotation) return false;
        this.draw(viewport, annotation, svgDrawingHelper);
        return true;
      };

      const trackHover = this.mouseMoveCallback;
      this.mouseMoveCallback = (evt, annotations) => {
        const changed = trackHover(evt, annotations);
        const { element, viewportId } = evt.detail;
        if (this.hoveredViewportId === viewportId) return changed;
        this.hoveredViewportId = viewportId;
        if (!this.watchedElements.has(element)) {
          this.watchedElements.add(element);
          element.addEventListener('pointerleave', () => {
            if (this.hoveredViewportId !== viewportId) return;
            this.hoveredViewportId = null;
            utilities.triggerAnnotationRenderForViewportIds([viewportId]);
          });
        }
        return true;
      };
    }

    /** Lines, handles and centre mark of one viewport, from the geometry the base class computed. */
    private draw(viewport: Types.IEnabledElement['viewport'], annotation: CrosshairsAnnotation, svg: ToolTypes.SVGDrawingHelper): void {
      const { annotationUID, data } = annotation;
      if (!annotationUID) return;
      const points = data.handles.rotationPoints;
      const { activeOperation } = data.handles;
      const rotating = activeOperation === OPERATION.ROTATE;
      const showHandles = rotating || this.hoveredViewportId === viewport.id;

      // The base class pushes two points per line: one for each half of the segment.
      for (let i = 0; i + 1 < points.length; i += 2) {
        const one = points[i] as RotationPoint;
        const two = points[i + 1] as RotationPoint;
        const other = one[1];
        const [endOne, endTwo] = [one[3], two[3]];
        // Rotation handles sit at the ends of the segment (the base class puts them halfway).
        one[0] = viewport.canvasToWorld(endOne);
        two[0] = viewport.canvasToWorld(endTwo);

        const color = this._getReferenceLineColor?.(other.id) ?? 'rgb(200, 200, 200)';
        const dragged = activeOperation === OPERATION.DRAG && data.activeViewportIds.includes(other.id);
        drawing.drawLine(svg, annotationUID, `mpr-line-${i}`, endTwo, endOne, {
          color,
          lineWidth: dragged ? LINE_WIDTH_ACTIVE : LINE_WIDTH,
        });
        if (showHandles && this._getReferenceLineDraggableRotatable?.(other.id)) {
          drawing.drawHandles(svg, annotationUID, `mpr-rotate-${i}`, [endOne, endTwo], {
            color,
            handleRadius: HANDLE_RADIUS,
            lineWidth: 1.5,
            fill: rotating ? color : 'transparent',
            type: 'circle',
          });
        }
      }

      if (points.length >= 4) {
        const [x, y] = viewport.worldToCanvas(this.toolCenter);
        const mark = { color: CROSSHAIRS_CENTER_COLOR, lineWidth: LINE_WIDTH };
        drawing.drawLine(svg, annotationUID, 'mpr-center-h', [x - CENTER_MARK, y], [x + CENTER_MARK, y], mark);
        drawing.drawLine(svg, annotationUID, 'mpr-center-v', [x, y - CENTER_MARK], [x, y + CENTER_MARK], mark);
      }
    }

    /** As the base class, but rotation stays available in minimal mode. */
    override _getRotationHandleNearImagePoint(
      viewport: Types.IViewport,
      annotation: CrosshairsAnnotation,
      canvasCoords: Types.Point2,
      proximity: number,
    ): Types.Point3 | null {
      const { data } = annotation;
      for (const [world, other] of data.handles.rotationPoints) {
        if (!this._getReferenceLineControllable?.(other.id) || !this._getReferenceLineDraggableRotatable?.(other.id)) {
          continue;
        }
        const [x, y] = viewport.worldToCanvas(world);
        if (Math.hypot(canvasCoords[0] - x, canvasCoords[1] - y) < proximity) {
          data.handles.activeOperation = OPERATION.ROTATE;
          this.editData = { annotation };
          return world;
        }
      }
      return null;
    }
  }

  crosshairsToolClass = MprCrosshairsTool;
  return MprCrosshairsTool;
}
