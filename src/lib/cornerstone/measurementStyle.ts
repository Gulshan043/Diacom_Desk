import type { AnnotationTool, Types as ToolTypes } from '@cornerstonejs/tools';
import { requireCornerstone } from './imageIds';
import { MEASUREMENT_TOOLS } from './toolPlan';

/**
 * How every measurement looks on the image, whatever the tool: orange lines,
 * filled cyan handles while it is drawn, selected or under the pointer, and
 * its values in orange on a navy box, joined to it by a dashed orange line.
 */
export const MEASUREMENT_COLOR = 'rgb(255, 165, 0)';
/** Under the pointer: a lighter orange. */
const COLOR_HOVER = 'rgb(255, 204, 102)';
const HANDLE_COLOR = 'rgb(38, 182, 235)';
const HANDLE_RADIUS = 3.5;
const TEXT_BOX_BACKGROUND = 'rgba(14, 36, 82, 0.9)';

const MEASUREMENT_STYLE: ToolTypes.AnnotationStyle.AnnotationStyle = {
  color: MEASUREMENT_COLOR,
  // Cornerstone selects a new measurement as soon as it is drawn. Selected
  // keeps the normal colours; the handles are what show the selection.
  colorSelected: MEASUREMENT_COLOR,
  colorHighlighted: COLOR_HOVER,
  lineWidth: '1.5',
  lineDash: '',
  textBoxColor: MEASUREMENT_COLOR,
  textBoxColorSelected: MEASUREMENT_COLOR,
  textBoxColorHighlighted: COLOR_HOVER,
  textBoxBackground: TEXT_BOX_BACKGROUND,
  textBoxFontSize: '13px',
  textBoxMargin: '6',
  textBoxBorderRadius: '2',
  textBoxLinkLineWidth: '1',
  textBoxLinkLineDash: '3,3',
};

/**
 * Sets the measurement look for every measurement tool in Cornerstone's
 * default tool styles, keeping the other tools' styles. Idempotent.
 */
export function applyMeasurementStyle(): void {
  const { style } = requireCornerstone().tools.annotation.config;
  style.setDefaultToolStyles({
    ...style.getDefaultToolStyles(),
    ...Object.fromEntries(MEASUREMENT_TOOLS.map((tool) => [tool, MEASUREMENT_STYLE])),
  });
}

/**
 * Makes a measurement tool also draw filled cyan handles at its points
 * (a line's ends, an angle's three points, an ellipse's or a rectangle's
 * four, a circle's centre and edge point) while a measurement is selected or
 * under the pointer. That includes one being drawn, which Cornerstone
 * selects at once. Cornerstone's own handle still marks the one under the
 * pointer. Wraps the tool instance's renderAnnotation, which Cornerstone's
 * tools set in their constructors; geometry, statistics and hit-testing are
 * the tool's own.
 */
export function showMeasurementHandles(tool: AnnotationTool): void {
  const { drawHandles } = requireCornerstone().tools.drawing;
  const { state, selection, visibility } = requireCornerstone().tools.annotation;
  // Bound: some tools (the outline tools) define it as a method that uses `this`.
  const render = tool.renderAnnotation.bind(tool);
  tool.renderAnnotation = (enabledElement, svgDrawingHelper) => {
    const rendered: unknown = render(enabledElement, svgDrawingHelper);
    if (!rendered) return rendered;
    const { viewport } = enabledElement;
    const { element } = viewport;
    const annotations = tool.filterInteractableAnnotationsForElement(
      element,
      state.getAnnotations(tool.getToolName(), element) ?? [],
    );
    for (const annotation of annotations ?? []) {
      const uid = annotation.annotationUID;
      if (!uid || !visibility.isAnnotationVisible(uid)) continue;
      if (!annotation.highlighted && !selection.isAnnotationSelected(uid)) continue;
      const points = annotation.data.handles?.points ?? [];
      drawHandles(
        svgDrawingHelper,
        uid,
        'measurement-handles',
        points.map((point) => viewport.worldToCanvas(point)),
        { color: HANDLE_COLOR, fill: HANDLE_COLOR, handleRadius: String(HANDLE_RADIUS), lineWidth: 1 },
      );
    }
    return rendered;
  };
}
