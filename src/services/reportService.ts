import { MEASUREMENT_LABELS } from '@/lib/cornerstone/measurements';
import {
  keyImageHtml,
  measurementsHtml,
  reportTemplate,
  type ReportMeasurement,
} from '@/lib/report/reportTemplate';
import { capturePaneImage } from '@/services/viewerService';
import { selectPaneSeries, useViewerStore } from '@/store/viewerStore';
import type { DicomSeries } from '@/types/dicom';

/** Key images are scaled down to this width: plenty for a report, and the draft stays small. */
const KEY_IMAGE_MAX_WIDTH = 1024;

const seriesName = (series: DicomSeries) =>
  series.seriesDescription?.trim() || (series.seriesNumber !== null ? `Series ${series.seriesNumber}` : 'Series');

/** The report a study opens with: its draft, else a new report from the template. */
export function reportForStudy(studyInstanceUID: string): string {
  const state = useViewerStore.getState();
  const draft = state.reports[studyInstanceUID];
  if (draft !== undefined) return draft;
  const study = state.studies.find((s) => s.studyInstanceUID === studyInstanceUID);
  if (!study) return '';
  // Age and sex are per instance; any instance of the study has them.
  const firstInstanceId = study.series.find((s) => s.instanceIds.length > 0)?.instanceIds[0];
  const patient = firstInstanceId ? (state.instances[firstInstanceId]?.metadata ?? null) : null;
  return reportTemplate(study, patient);
}

/** A captured image as a JPEG data: URL, no wider than KEY_IMAGE_MAX_WIDTH. */
async function reportImageSource(image: Blob): Promise<string> {
  const bitmap = await createImageBitmap(image);
  try {
    const scale = Math.min(1, KEY_IMAGE_MAX_WIDTH / bitmap.width);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('The image could not be drawn.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.9);
  } finally {
    bitmap.close();
  }
}

/**
 * The image in the active pane (with its measurements, without the text
 * overlay) as report HTML with a caption. Null, after a toast saying why,
 * when there is no image to add.
 */
export async function keyImageForReport(): Promise<string | null> {
  const state = useViewerStore.getState();
  const capture = capturePaneImage();
  if (!capture) {
    state.showToast(state.mpr ? 'Key images are added from the original images. Close MPR first.' : 'Show an image first.');
    return null;
  }
  // The caption describes the image as captured, even if the pane moves on meanwhile.
  const series = selectPaneSeries(state, state.activePane);
  const index = state.panes[state.activePane]?.imageIndex ?? 0;
  const caption = series
    ? `Key image: ${seriesName(series)}, image ${index + 1} of ${series.instanceIds.length}`
    : 'Key image';
  try {
    return keyImageHtml(await reportImageSource(await capture), caption);
  } catch (error) {
    console.warn('[DICOM Desk] Could not add the key image', error);
    state.showToast('The image could not be added to the report.');
    return null;
  }
}

/**
 * Every measurement drawn on the study's images, by series and image, as
 * report HTML. Null, after a toast saying why, when there are none.
 */
export function measurementsForReport(studyInstanceUID: string): string | null {
  const state = useViewerStore.getState();
  const study = state.studies.find((s) => s.studyInstanceUID === studyInstanceUID);
  if (!study) return null;

  const where = new Map<string, { order: number; location: string }>();
  let order = 0;
  for (const series of study.series) {
    series.instanceIds.forEach((id, i) => {
      where.set(id, { order: order++, location: `${seriesName(series)}, image ${i + 1}` });
    });
  }

  const items: (ReportMeasurement & { order: number })[] = [];
  for (const m of state.measurements) {
    const place = m.instanceId ? where.get(m.instanceId) : undefined;
    if (!place) continue;
    items.push({ label: MEASUREMENT_LABELS[m.tool], value: m.value, detail: m.detail, location: place.location, order: place.order });
  }
  if (items.length === 0) {
    state.showToast('No measurements on this study yet. Draw some with Length, Ellipse or the Measurement menu.');
    return null;
  }
  // Stable sort: measurements on one image keep the order they were drawn in.
  items.sort((a, b) => a.order - b.order);
  return measurementsHtml(items);
}
