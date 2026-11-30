/**
 * HTML for the report editor: the starting template of a study's report and
 * the snippets inserted into it (key images, measurements). Pure functions;
 * every value read from a DICOM header is escaped, since headers are untrusted.
 */
import {
  formatDicomDateShort,
  formatDicomTimeShort,
  formatPatientAge,
  formatPatientSex,
  formatPersonName,
} from '@/lib/dicom/format';
import type { DicomInstanceMetadata, DicomStudy } from '@/types/dicom';

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => HTML_ESCAPES[c]!);
}

const NOT_RECORDED = '—';

/** A header cell's text, escaped, or a dash when the file does not say. */
const cell = (value: string | null | undefined) => escapeHtml(value?.trim() || NOT_RECORDED);

/** The series of a study as the technique lists them: descriptions, else "Series <n>", without repeats. */
export function seriesNames(study: DicomStudy): string[] {
  const names = study.series.map(
    (s, i) => s.seriesDescription?.trim() || (s.seriesNumber !== null ? `Series ${s.seriesNumber}` : `Series ${i + 1}`),
  );
  return [...new Set(names)];
}

/**
 * The starting report of a study: a header with the patient and exam, then
 * the usual sections, empty. `patient` is any instance of the study, for the
 * attributes the study itself does not carry (age, sex).
 */
export function reportTemplate(study: DicomStudy, patient: Pick<DicomInstanceMetadata, 'patientAge' | 'patientSex'> | null): string {
  const modality = study.modalities.join(', ');
  const exam = [modality, study.studyDescription?.trim()].filter(Boolean).join(' · ');
  const ageSex = [formatPatientAge(patient?.patientAge ?? null), formatPatientSex(patient?.patientSex ?? null)]
    .filter(Boolean)
    .join(' / ');
  const studyDate = [formatDicomDateShort(study.studyDate), formatDicomTimeShort(study.studyTime)].filter(Boolean).join(' ');
  const series = seriesNames(study);
  const technique = series.length > 0 ? `${escapeHtml(modality || 'Imaging')} examination. Series: ${escapeHtml(series.join(', '))}.` : '<br>';

  const row = (label1: string, value1: string, label2: string, value2: string) =>
    `<tr><td><strong>${label1}</strong></td><td>${value1}</td><td><strong>${label2}</strong></td><td>${value2}</td></tr>`;

  return [
    '<h2>Radiology report</h2>',
    '<table class="e-rte-table" style="width: 100%; min-width: 0px;"><tbody>',
    row('Patient', cell(formatPersonName(study.patientName)), 'Patient ID', cell(study.patientID)),
    row('Age / Sex', cell(ageSex), 'Study date', cell(studyDate)),
    row('Exam', cell(exam), 'Accession', cell(study.accessionNumber)),
    '</tbody></table>',
    '<h3>Clinical history</h3><p><br></p>',
    `<h3>Technique</h3><p>${technique}</p>`,
    '<h3>Comparison</h3><p>None available.</p>',
    '<h3>Findings</h3><p><br></p>',
    '<h3>Impression</h3><ol><li><br></li></ol>',
  ].join('');
}

/** A key image with its caption. `src` is a data: URL of the captured image. */
export function keyImageHtml(src: string, caption: string): string {
  const text = escapeHtml(caption);
  return (
    `<p><img class="e-rte-image e-imginline" src="${escapeHtml(src)}" alt="${text}" style="width: 100%; max-width: 32rem;"></p>` +
    `<p><em>${text}</em></p>`
  );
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

/** Measurements as a list for the findings. Empty input gives an empty string. */
export function measurementsHtml(measurements: readonly ReportMeasurement[]): string {
  if (measurements.length === 0) return '';
  const items = measurements.map((m) => {
    const detail = m.detail ? ` (${escapeHtml(m.detail)})` : '';
    const location = m.location ? ` — ${escapeHtml(m.location)}` : '';
    return `<li>${escapeHtml(m.label)}: ${escapeHtml(m.value)}${detail}${location}</li>`;
  });
  return `<p><strong>Measurements</strong></p><ul>${items.join('')}</ul>`;
}
