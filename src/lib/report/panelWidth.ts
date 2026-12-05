/**
 * Width of the report panel, in CSS pixels. The user sets it by dragging the
 * panel's edge; it is kept in this browser (a layout preference, no patient
 * data). Whatever was chosen, the image keeps some room beside the panel.
 */

export const REPORT_PANEL_MIN_WIDTH = 360;
/**
 * Until the user chooses, the panel takes this share of the window, and at
 * least REPORT_PANEL_DEFAULT_MIN_WIDTH: room for an A4 page at the report's
 * 77% zoom, without scrolling sideways.
 */
const REPORT_PANEL_DEFAULT_SHARE = 0.45;
const REPORT_PANEL_DEFAULT_MIN_WIDTH = 680;
/**
 * Room kept beside the panel for the series column and the image, from lg
 * (1024px) where the panel sits beside the image. REPORT_PANEL_WIDTH
 * (ReportPanel.tsx) applies the same limit in CSS: change both together.
 */
export const REPORT_PANEL_RESERVED_WIDTH = 480;
const LG_BREAKPOINT = 1024;
const STORAGE_KEY = 'dicom-desk:report-panel-width';

/** The widest the panel can be in a viewport this wide. Below lg it covers the image and may take the full width. */
export function maxReportPanelWidth(viewportWidth: number): number {
  const max = viewportWidth >= LG_BREAKPOINT ? viewportWidth - REPORT_PANEL_RESERVED_WIDTH : viewportWidth;
  return Math.max(REPORT_PANEL_MIN_WIDTH, Math.round(max));
}

export function clampReportPanelWidth(width: number, viewportWidth: number): number {
  return Math.min(Math.max(Math.round(width), REPORT_PANEL_MIN_WIDTH), maxReportPanelWidth(viewportWidth));
}

/** The panel's width until the user chooses one, in a viewport this wide. */
export function defaultReportPanelWidth(viewportWidth: number): number {
  const width = Math.max(REPORT_PANEL_DEFAULT_MIN_WIDTH, viewportWidth * REPORT_PANEL_DEFAULT_SHARE);
  return Number.isFinite(width) ? clampReportPanelWidth(width, viewportWidth) : REPORT_PANEL_DEFAULT_MIN_WIDTH;
}

/** The width chosen last time, or the default. */
export function loadReportPanelWidth(): number {
  try {
    const saved = Number(localStorage.getItem(STORAGE_KEY));
    if (Number.isFinite(saved) && saved >= REPORT_PANEL_MIN_WIDTH) return Math.round(saved);
  } catch {
    // No storage (server rendering, tests, storage disabled).
  }
  return defaultReportPanelWidth(typeof window === 'undefined' ? Number.POSITIVE_INFINITY : window.innerWidth);
}

export function saveReportPanelWidth(width: number): void {
  try {
    localStorage.setItem(STORAGE_KEY, String(Math.round(width)));
  } catch {
    // Not remembered; the width still applies to this session.
  }
}
