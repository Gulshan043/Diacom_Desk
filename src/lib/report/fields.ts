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
 *
 * Templates brought from other reporting systems write them with single
 * braces and their own names, like {PatientId} or {Age/Sex}: those are
 * filled too (FIELD_ALIASES). Names are matched whatever their case.
 */

export const REPORT_FIELDS = [
  { key: 'PatientName', label: 'Patient name' },
  { key: 'PatientID', label: 'Patient ID' },
  { key: 'PatientAge', label: 'Patient age' },
  { key: 'PatientSex', label: 'Patient sex' },
  { key: 'PatientAgeSex', label: 'Age / sex' },
  { key: 'PatientBirthDate', label: 'Date of birth' },
  { key: 'StudyDate', label: 'Study date' },
  { key: 'StudyDescription', label: 'Study description' },
  { key: 'Modality', label: 'Modality' },
  { key: 'BodyPart', label: 'Body part' },
  { key: 'AccessionNumber', label: 'Accession number' },
  { key: 'Series', label: 'Series list' },
  { key: 'ReportDate', label: 'Report date' },
  { key: 'Doctor', label: 'Reporting doctor' },
  { key: 'ReferringDoctor', label: 'Referring doctor' },
] as const;

export type ReportFieldKey = (typeof REPORT_FIELDS)[number]['key'];
export type ReportFieldValues = Record<ReportFieldKey, string>;

/**
 * Other names for the fields, as other reporting systems write them (lower
 * case; spaces and underscores ignored). A field's own key always works too.
 */
export const FIELD_ALIASES: Readonly<Record<string, ReportFieldKey>> = {
  name: 'PatientName',
  patient: 'PatientName',
  patid: 'PatientID',
  uhid: 'PatientID',
  mrn: 'PatientID',
  age: 'PatientAge',
  sex: 'PatientSex',
  gender: 'PatientSex',
  'age/sex': 'PatientAgeSex',
  'age/gender': 'PatientAgeSex',
  agesex: 'PatientAgeSex',
  dob: 'PatientBirthDate',
  birthdate: 'PatientBirthDate',
  dateofbirth: 'PatientBirthDate',
  study: 'StudyDescription',
  studyname: 'StudyDescription',
  examination: 'StudyDescription',
  exam: 'StudyDescription',
  accession: 'AccessionNumber',
  accessionno: 'AccessionNumber',
  date: 'ReportDate',
  reportingdoctor: 'Doctor',
  radiologist: 'Doctor',
  docname: 'Doctor',
  doctorname: 'Doctor',
  refdocname: 'ReferringDoctor',
  refdoc: 'ReferringDoctor',
  refdoctor: 'ReferringDoctor',
  referredby: 'ReferringDoctor',
  refphysician: 'ReferringDoctor',
  referringphysician: 'ReferringDoctor',
};

/** The field a placeholder's name stands for (its key or an alias, any case), or null. */
export function resolveField(name: string): ReportFieldKey | null {
  const normal = name.toLowerCase().replace(/[\s_]/g, '');
  return REPORT_FIELDS.find((field) => field.key.toLowerCase() === normal)?.key ?? FIELD_ALIASES[normal] ?? null;
}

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
  patient: Pick<DicomInstanceMetadata, 'patientAge' | 'patientSex' | 'patientBirthDate' | 'referringPhysicianName'> | null;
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
  const age = formatPatientAge(patient?.patientAge ?? null);
  const sex = formatPatientSex(patient?.patientSex ?? null);
  return {
    PatientName: value(formatPersonName(study.patientName)),
    PatientID: value(study.patientID),
    PatientAge: value(age),
    PatientSex: value(sex),
    PatientAgeSex: age || sex ? `${value(age)} / ${value(sex)}` : NOT_RECORDED,
    PatientBirthDate: value(formatDicomDateShort(patient?.patientBirthDate ?? null)),
    StudyDate: value(studyDate),
    StudyDescription: value(study.studyDescription),
    Modality: value(study.modalities.join(', ')),
    BodyPart: value(bodyPart),
    AccessionNumber: value(study.accessionNumber),
    Series: value(seriesNames(study).join(', ')),
    ReportDate: now.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }),
    Doctor: value(doctor),
    // Saved studies read before this field was: undefined.
    ReferringDoctor: value(formatPersonName(patient?.referringPhysicianName ?? null)),
  };
}

/** {{Name}} or {Name}: a name starts with a letter; it may hold digits, spaces, _ and / (as in {Age/Sex}). */
const TOKEN = /\{\{([A-Za-z][\w /]{0,40})\}\}|\{([A-Za-z][\w /]{0,40})\}/g;

/**
 * Fills the fields in an SFDT document (JSON text), in either form and by
 * any of their names. Placeholders inside one run of text are replaced here;
 * one split across runs (formatting changed inside it) is left for the
 * editor's own find and replace (fieldSearches). Values are JSON-escaped, so
 * they stay text whatever they contain. Unknown placeholders are kept, like
 * a template's own {Impression} for the doctor to write.
 */
export function fillFields(sfdt: string, values: ReportFieldValues): string {
  return sfdt.replace(TOKEN, (token, double: string | undefined, single: string | undefined) => {
    const key = resolveField(double ?? single ?? '');
    return key ? JSON.stringify(values[key]).slice(1, -1) : token;
  });
}

/**
 * Every spelling of every field with its value, for the editor's find and
 * replace (which ignores case): {{Key}} first, so that {Key} does not match
 * inside it, then {Key} and the aliases.
 */
export function fieldSearches(values: ReportFieldValues): Record<string, string> {
  const searches: Record<string, string> = {};
  for (const { key } of REPORT_FIELDS) searches[fieldToken(key)] = values[key];
  for (const { key } of REPORT_FIELDS) searches[`{${key}}`] = values[key];
  for (const [alias, key] of Object.entries(FIELD_ALIASES)) searches[`{${alias}}`] = values[key];
  return searches;
}
