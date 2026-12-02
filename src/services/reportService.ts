import { MEASUREMENT_LABELS } from '@/lib/cornerstone/measurements';
import { fillFields, reportFieldValues, type ReportFieldValues } from '@/lib/report/fields';
import {
  keyImageSfdt,
  measurementsSfdt,
  standardReport,
  type ReportMeasurement,
} from '@/lib/report/reportTemplate';
import { fetchTemplate } from '@/services/templateService';
import { capturePaneImage } from '@/services/viewerService';
import { useAuthStore } from '@/store/authStore';
import { selectPaneSeries, useViewerStore } from '@/store/viewerStore';
import type { DicomSeries } from '@/types/dicom';

/**
 * Report content: what a study's report starts from (the standard report or a
 * saved template, with its fields filled), and the snippets added to it (key
 * images, measurements). Documents are SFDT, the Document Editor's format.
 */

/** Key images are scaled down to this width: plenty for a report, and the draft stays small. */
const KEY_IMAGE_MAX_WIDTH = 1024;

const seriesName = (series: DicomSeries) =>
  series.seriesDescription?.trim() || (series.seriesNumber !== null ? `Series ${series.seriesNumber}` : 'Series');

/** The values of the report fields for a study, or null when it is not loaded. */
export function reportFieldsForStudy(studyInstanceUID: string, now = new Date()): ReportFieldValues | null {
  const state = useViewerStore.getState();
  const study = state.studies.find((s) => s.studyInstanceUID === studyInstanceUID);
  if (!study) return null;
  const instanceIds = study.series.flatMap((s) => s.instanceIds);
  // Age, sex and birth date are per instance; any instance of the study has them.
  const first = instanceIds[0];
  const patient = first ? (state.instances[first]?.metadata ?? null) : null;
  const bodyPart =
    instanceIds.map((id) => state.instances[id]?.metadata.bodyPartExamined?.trim()).find((part) => part) ?? null;
  return reportFieldValues({ study, patient, bodyPart, doctor: useAuthStore.getState().user?.name ?? null, now });
}

export type StartResult =
  | {
      ok: true;
      content: string;
      fields: ReportFieldValues;
      /** The page header and footer (SFDT, fields filled): the letterhead of the template's master. */
      header?: string;
      footer?: string;
    }
  | { ok: false; message: string };

/**
 * The document a study's report starts from: `templateId`'s (a saved report
 * template), or the standard report for null, with the study's values in
 * its fields. `fields` is returned too, for placeholders the editor fills;
 * and the template's master's header and footer, for the editor to put in
 * the page header and footer.
 */
export async function startReport(studyInstanceUID: string, templateId: string | null): Promise<StartResult> {
  const fields = reportFieldsForStudy(studyInstanceUID);
  if (!fields) return { ok: false, message: 'Open a study to write its report.' };
  if (templateId === null) return { ok: true, content: fillFields(standardReport(), fields), fields };
  const result = await fetchTemplate(templateId);
  if (!result.ok) return { ok: false, message: result.message };
  const { header, footer } = result.value.letterhead ?? {};
  return {
    ok: true,
    content: fillFields(result.value.content, fields),
    fields,
    header: header ? fillFields(header, fields) : undefined,
    footer: footer ? fillFields(footer, fields) : undefined,
  };
}

interface ReportImage {
  src: string;
  width: number;
  height: number;
}

/** A captured image as a JPEG data: URL, no wider than KEY_IMAGE_MAX_WIDTH, with its size. */
async function reportImage(image: Blob): Promise<ReportImage> {
  const bitmap = await createImageBitmap(image);
  try {
    const scale = Math.min(1, KEY_IMAGE_MAX_WIDTH / bitmap.width);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('The image could not be drawn.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return { src: canvas.toDataURL('image/jpeg', 0.9), width: canvas.width, height: canvas.height };
  } finally {
    bitmap.close();
  }
}

/**
 * The image in the active pane (with its measurements, without the text
 * overlay) and a caption, to paste into the report. Null, after a toast
 * saying why, when there is no image to add.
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
    const image = await reportImage(await capture);
    return keyImageSfdt(image.src, image.width, image.height, caption);
  } catch (error) {
    console.warn('[DICOM Desk] Could not add the key image', error);
    state.showToast('The image could not be added to the report.');
    return null;
  }
}

/**
 * Every measurement drawn on the study's images, by series and image, to
 * paste into the report. Null, after a toast saying why, when there are none.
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
  return measurementsSfdt(items);
}
