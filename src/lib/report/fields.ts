import {
  formatDicomDateShort,
  formatDicomTimeShort,
  formatPatientAge,
  formatPatientSex,
  formatPersonName,
} from '@/lib/dicom/format';
import type { DicomInstanceMetadata, DicomStudy } from '@/types/dicom';

/**
 * Report fields: placeholders a template contains, like {{PatientName}},
 * filled with the study's values when a report starts from it. The template
 * editor's Insert field menu lists them.
 */

export const REPORT_FIELDS = [
  { key: 'PatientName', label: 'Patient name' },
  { key: 'PatientID', label: 'Patient ID' },
  { key: 'PatientAge', label: 'Patient age' },
  { key: 'PatientSex', label: 'Patient sex' },
  { key: 'PatientBirthDate', label: 'Date of birth' },
  { key: 'StudyDate', label: 'Study date' },
  { key: 'StudyDescription', label: 'Study description' },
  { key: 'Modality', label: 'Modality' },
  { key: 'BodyPart', label: 'Body part' },
  { key: 'AccessionNumber', label: 'Accession number' },
  { key: 'Series', label: 'Series list' },
  { key: 'ReportDate', label: 'Report date' },
  { key: 'Doctor', label: 'Reporting doctor' },
] as const;

export type ReportFieldKey = (typeof REPORT_FIELDS)[number]['key'];
export type ReportFieldValues = Record<ReportFieldKey, string>;

/** The placeholder a template contains for a field: {{PatientName}}. */
export const fieldToken = (key: ReportFieldKey) => `{{${key}}}`;

/** What a field shows when the files do not say. */
export const NOT_RECORDED = '—';

/** The series of a study as a report lists them: descriptions, else "Series <n>", without repeats. */
export function seriesNames(study: DicomStudy): string[] {
  const names = study.series.map(
    (s, i) => s.seriesDescription?.trim() || (s.seriesNumber !== null ? `Series ${s.seriesNumber}` : `Series ${i + 1}`),
  );
  return [...new Set(names)];
}

export interface ReportFieldSources {
  study: DicomStudy;
  /** Any instance of the study: age, sex and birth date are per instance. */
  patient: Pick<DicomInstanceMetadata, 'patientAge' | 'patientSex' | 'patientBirthDate'> | null;
  /** Body Part Examined of the study's first series that records it. */
  bodyPart: string | null;
  /** The signed-in user writing the report. */
  doctor: string | null;
  /** When the report is started. */
  now: Date;
}

/** The value of every field for a study. Missing values read as a dash. */
export function reportFieldValues({ study, patient, bodyPart, doctor, now }: ReportFieldSources): ReportFieldValues {
  const value = (text: string | null | undefined) => text?.trim() || NOT_RECORDED;
  const studyDate = [formatDicomDateShort(study.studyDate), formatDicomTimeShort(study.studyTime)].filter(Boolean).join(' ');
  return {
    PatientName: value(formatPersonName(study.patientName)),
    PatientID: value(study.patientID),
    PatientAge: value(formatPatientAge(patient?.patientAge ?? null)),
    PatientSex: value(formatPatientSex(patient?.patientSex ?? null)),
    PatientBirthDate: value(formatDicomDateShort(patient?.patientBirthDate ?? null)),
    StudyDate: value(studyDate),
    StudyDescription: value(study.studyDescription),
    Modality: value(study.modalities.join(', ')),
    BodyPart: value(bodyPart),
    AccessionNumber: value(study.accessionNumber),
    Series: value(seriesNames(study).join(', ')),
    ReportDate: now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
    Doctor: value(doctor),
  };
}

const TOKEN = /\{\{([A-Za-z]+)\}\}/g;
const isField = (key: string): key is ReportFieldKey => REPORT_FIELDS.some((field) => field.key === key);

/**
 * Fills the fields in an SFDT document (JSON text). Placeholders inside one
 * run of text are replaced here; one split across runs (formatting changed
 * inside it) is left for the editor's own find and replace. Values are
 * JSON-escaped, so they stay text whatever they contain. Unknown
 * placeholders are kept.
 */
export function fillFields(sfdt: string, values: ReportFieldValues): string {
  return sfdt.replace(TOKEN, (token, key: string) => (isField(key) ? JSON.stringify(values[key]).slice(1, -1) : token));
}
