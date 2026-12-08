import { MEASUREMENT_LABELS } from '@/lib/cornerstone/measurements';
import { fillFields, reportFieldValues, type ReportFieldValues } from '@/lib/report/fields';
import {
  keyImageSfdt,
  measurementsSfdt,
  standardReport,
  type ReportMeasurement,
} from '@/lib/report/reportTemplate';
import { fetchTemplate } from '@/services/templateService';
import { capturePaneImage, type PaneCapture } from '@/services/viewerService';
import { useAuthStore } from '@/store/authStore';
import {
  selectPaneKeyImageCount,
  selectPaneSeries,
  useViewerStore,
  type KeyImage,
  type KeyImageKind,
} from '@/store/viewerStore';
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

/** Which image to take as a key image, and how: the active pane's, whole and without its text, by default. */
export interface KeyImageChoice extends PaneCapture {
  pane?: number;
}

let keyImageSequence = 0;

/**
 * Captures the image in a pane (with its measurements; without the text
 * overlay unless `withDetails`; cropped to `region` if given) as a key image
 * with its caption, and the study it is of. Null, after a toast saying why,
 * when there is no image to take.
 */
async function captureKeyImage({
  pane,
  withDetails,
  region,
}: KeyImageChoice): Promise<{ studyInstanceUID: string; image: KeyImage } | null> {
  const state = useViewerStore.getState();
  const paneIndex = pane ?? state.activePane;
  const series = selectPaneSeries(state, paneIndex);
  const capture = series ? capturePaneImage(paneIndex, { withDetails, region }) : null;
  if (!series || !capture) {
    state.showToast(state.mpr ? 'Key images are taken from the original images. Close MPR first.' : 'Show an image first.');
    return null;
  }
  // The caption and source describe the image as captured, even if the pane moves on meanwhile.
  const index = state.panes[paneIndex]?.imageIndex ?? 0;
  const instanceId = state.panes[paneIndex]?.instanceId ?? null;
  const caption = `Key image: ${seriesName(series)}, image ${index + 1} of ${series.instanceIds.length}`;
  const kind: KeyImageKind = region ? (region.kind === 'rect' ? 'selection' : 'freeform') : withDetails ? 'details' : 'full';
  try {
    const image = await reportImage(await capture);
    return {
      studyInstanceUID: series.studyInstanceUID,
      image: { id: `key-image-${++keyImageSequence}`, kind, ...image, caption, instanceId },
    };
  } catch (error) {
    console.warn('[DICOM Desk] Could not capture the key image', error);
    state.showToast('The key image could not be captured.');
    return null;
  }
}

/** A key image with its caption, as SFDT to paste into the report. */
export const keyImageSnippet = (image: KeyImage): string =>
  keyImageSfdt(image.src, image.width, image.height, image.caption);

/**
 * The report editor's Key image (its Insert tab): the active pane's image,
 * whole, as SFDT for the report. Kept with the study's key images too. Null,
 * after a toast saying why, when there is no image to add.
 */
export async function keyImageForReport(): Promise<string | null> {
  const captured = await captureKeyImage({});
  if (!captured) return null;
  useViewerStore.getState().addKeyImage(captured.studyInstanceUID, captured.image);
  return keyImageSnippet(captured.image);
}

/** A pane's key image is being captured: another waits for it. */
let savingKeyImage = false;

/**
 * A pane's Key image menu: captures its image and keeps it with the study's
 * key images, to add to the report from the Key images dialog whenever wanted.
 * No report needs to be open. With `replace` (the menu of an image already
 * captured) it takes the place of the key image taken from that image.
 */
export async function saveKeyImage(choice: KeyImageChoice, replace = false): Promise<void> {
  if (savingKeyImage) return;
  savingKeyImage = true;
  try {
    const captured = await captureKeyImage(choice);
    if (!captured) return;
    const store = useViewerStore.getState();
    if (replace) store.replaceKeyImage(captured.studyInstanceUID, captured.image);
    else store.addKeyImage(captured.studyInstanceUID, captured.image);
    const state = useViewerStore.getState();
    const count = state.keyImages[captured.studyInstanceUID]?.length ?? 0;
    state.showToast(
      replace ? 'Key image updated.' : `Key image saved (${count} in this study). Add it to the report from Key images.`,
    );
  } finally {
    savingKeyImage = false;
  }
}

/** Delete key image, in a pane's Key image menu: the key images taken from the image it shows go. */
export function removePaneKeyImages(pane: number): void {
  const state = useViewerStore.getState();
  const series = selectPaneSeries(state, pane);
  const instanceId = state.panes[pane]?.instanceId;
  const count = selectPaneKeyImageCount(state, pane);
  if (!series || !instanceId || count === 0) return;
  state.removeKeyImagesOf(series.studyInstanceUID, instanceId);
  state.showToast(count === 1 ? 'Key image removed.' : `${count} key images of this image removed.`);
}

/** Puts a snippet into the open report without taking the focus; false when no report is open. */
type ReportInsert = (sfdt: string) => boolean;

let reportInsert: ReportInsert | null = null;

/** The report panel takes key images while it is mounted. Returns the function that stops it. */
export function receiveKeyImages(insert: ReportInsert): () => void {
  reportInsert = insert;
  return () => {
    if (reportInsert === insert) reportInsert = null;
  };
}

/**
 * Adds key images to the open report, in order, after the caret's paragraph
 * (whether or not the report panel shows). Returns how many were added: none
 * when no report is open.
 */
export function addKeyImagesToReport(images: readonly KeyImage[]): number {
  let added = 0;
  for (const image of images) {
    if (!reportInsert?.(keyImageSnippet(image))) break;
    added++;
  }
  return added;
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
