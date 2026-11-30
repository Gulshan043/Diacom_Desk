import { fieldToken as f } from './fields';
import { imageParagraph, paragraph, sfdtDocument, table, text, type Block } from './sfdt';

/**
 * The documents the app writes into reports (SFDT): the standard report a
 * study can start from without a saved template, a captioned key image and
 * a list of measurements. Pure.
 */

const ACCENT = '#1F4E79';
const heading = (value: string): Block =>
  paragraph([text(value.toUpperCase(), { bold: true, fontSize: 11, fontColor: ACCENT })], { beforeSpacing: 12, afterSpacing: 4 });
const label = (value: string) => paragraph([text(value, { bold: true })]);

/**
 * The standard report: a header with the patient and exam, the usual
 * sections, and who reported it. Its values are report fields, filled like a
 * saved template's (fields.ts).
 */
export function standardReport(): string {
  return sfdtDocument([
    paragraph([text('Radiology report', { bold: true, fontSize: 16, fontColor: ACCENT })], { afterSpacing: 10 }),
    table(
      [
        [[label('Patient')], [paragraph(f('PatientName'))], [label('Patient ID')], [paragraph(f('PatientID'))]],
        [[label('Age / Sex')], [paragraph(`${f('PatientAge')} / ${f('PatientSex')}`)], [label('Study date')], [paragraph(f('StudyDate'))]],
        [[label('Exam')], [paragraph(`${f('Modality')} · ${f('StudyDescription')}`)], [label('Accession')], [paragraph(f('AccessionNumber'))]],
      ],
      [1, 1.6, 1, 1.4],
    ),
    heading('Clinical history'),
    paragraph(''),
    heading('Technique'),
    paragraph(`${f('Modality')} examination. Series: ${f('Series')}.`),
    heading('Comparison'),
    paragraph('None available.'),
    heading('Findings'),
    paragraph(''),
    heading('Impression'),
    paragraph('1. '),
    paragraph([text(`Reported by ${f('Doctor')} on ${f('ReportDate')}`, { italic: true, fontColor: '#595959' })], {
      beforeSpacing: 18,
    }),
  ]);
}

/**
 * A key image with its caption, to paste into a report. `width` and `height`
 * are the captured image's pixels; it is shown at most 360pt wide (about
 * three quarters of the text width).
 */
export function keyImageSfdt(src: string, width: number, height: number, caption: string): string {
  const scale = Math.min(1, 360 / Math.max(1, width));
  return sfdtDocument([
    imageParagraph(src, Math.round(width * scale), Math.round(height * scale), caption),
    paragraph([text(caption, { italic: true, fontColor: '#595959' })], { afterSpacing: 10 }),
  ]);
}

export interface ReportMeasurement {
  /** What was measured, e.g. "Length". */
  label: string;
  /** e.g. "42.3 mm". */
  value: string;
  detail: string | null;
  /** Where it was drawn, e.g. "Sag T2, image 12". */
  location: string | null;
}

/** One line per measurement, as the findings list them: "Length: 42.3 mm — Sag T2, image 12". */
export function measurementLine(m: ReportMeasurement): string {
  const detail = m.detail ? ` (${m.detail})` : '';
  const location = m.location ? ` — ${m.location}` : '';
  return `${m.label}: ${m.value}${detail}${location}`;
}

/** Measurements as a list for the findings; null for none. */
export function measurementsSfdt(measurements: readonly ReportMeasurement[]): string | null {
  if (measurements.length === 0) return null;
  return sfdtDocument([
    paragraph([text('Measurements', { bold: true })], { afterSpacing: 2 }),
    ...measurements.map((m) => paragraph(`•  ${measurementLine(m)}`, { afterSpacing: 2 })),
    paragraph(''),
  ]);
}
