import { formatPersonName } from '@/lib/dicom/format';
import type { DicomStudy } from '@/types/dicom';
import type { SampleStudy } from '@/types/samples';

/** One row of the study list: a loaded study, or a sample not loaded yet. */
export interface StudyRow {
  key: string;
  kind: 'loaded' | 'sample';
  studyInstanceUID: string;
  /** Formatted for display ("Doe, Jane"). */
  patientName: string | null;
  patientID: string | null;
  studyDate: string | null;
  studyTime: string | null;
  studyDescription: string | null;
  accessionNumber: string | null;
  modalities: string[];
  seriesCount: number;
  imageCount: number;
  /** Set for sample rows and for loaded studies that came from a sample. */
  sampleId: string | null;
}

export type StudySortKey =
  | 'patientName'
  | 'patientID'
  | 'studyDate'
  | 'modalities'
  | 'studyDescription'
  | 'accessionNumber'
  | 'seriesCount'
  | 'imageCount';

export interface StudySort {
  key: StudySortKey;
  direction: 'asc' | 'desc';
}

export const DEFAULT_STUDY_SORT: StudySort = { key: 'studyDate', direction: 'desc' };

/**
 * Loaded studies first-class; samples are listed only while the same study
 * (by Study Instance UID) has not been loaded.
 */
export function buildStudyRows(studies: readonly DicomStudy[], samples: readonly SampleStudy[]): StudyRow[] {
  const sampleByStudy = new Map(samples.map((s) => [s.studyInstanceUID, s]));
  const rows: StudyRow[] = studies.map((study) => ({
    key: `study:${study.studyInstanceUID}`,
    kind: 'loaded',
    studyInstanceUID: study.studyInstanceUID,
    patientName: formatPersonName(study.patientName),
    patientID: study.patientID,
    studyDate: study.studyDate,
    studyTime: study.studyTime,
    studyDescription: study.studyDescription,
    accessionNumber: study.accessionNumber,
    modalities: study.modalities,
    seriesCount: study.series.length,
    imageCount: study.series.reduce((n, s) => n + s.instanceIds.length, 0),
    sampleId: sampleByStudy.get(study.studyInstanceUID)?.id ?? null,
  }));
  const loaded = new Set(studies.map((s) => s.studyInstanceUID));
  for (const sample of samples) {
    if (loaded.has(sample.studyInstanceUID)) continue;
    rows.push({
      key: `sample:${sample.id}`,
      kind: 'sample',
      studyInstanceUID: sample.studyInstanceUID,
      patientName: formatPersonName(sample.patientName),
      patientID: sample.patientID,
      studyDate: sample.studyDate,
      studyTime: sample.studyTime,
      studyDescription: sample.studyDescription,
      accessionNumber: sample.accessionNumber,
      modalities: sample.modalities,
      seriesCount: sample.seriesCount,
      imageCount: sample.imageCount,
      sampleId: sample.id,
    });
  }
  return rows;
}

/** Case-insensitive match on patient, ID, description, accession and modality. */
export function filterStudyRows(rows: readonly StudyRow[], query: string): StudyRow[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [...rows];
  return rows.filter((row) => {
    const haystack = [row.patientName, row.patientID, row.studyDescription, row.accessionNumber, ...row.modalities]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

function sortValue(row: StudyRow, key: StudySortKey): string | number | null {
  switch (key) {
    case 'studyDate':
      return row.studyDate ? `${row.studyDate}${row.studyTime ?? ''}` : null;
    case 'modalities':
      return row.modalities.length > 0 ? row.modalities.join('/') : null;
    default:
      return row[key];
  }
}

/** Sorts by one column; empty values always go last, ties keep the input order. */
export function sortStudyRows(rows: readonly StudyRow[], { key, direction }: StudySort): StudyRow[] {
  const factor = direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const va = sortValue(a, key);
    const vb = sortValue(b, key);
    if (va === null || vb === null) return va === vb ? 0 : va === null ? 1 : -1;
    const order =
      typeof va === 'number' && typeof vb === 'number'
        ? va - vb
        : String(va).localeCompare(String(vb), 'en', { numeric: true, sensitivity: 'base' });
    return order * factor;
  });
}

const asString = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);

/** Validates public/samples/manifest.json; malformed entries are dropped. */
export function parseSampleManifest(json: unknown): SampleStudy[] {
  const list = (json as { samples?: unknown } | null)?.samples;
  if (!Array.isArray(list)) return [];
  const samples: SampleStudy[] = [];
  for (const raw of list as Record<string, unknown>[]) {
    const id = asString(raw?.id);
    const studyInstanceUID = asString(raw?.studyInstanceUID);
    const files = Array.isArray(raw?.files) ? raw.files.filter((f): f is string => typeof f === 'string') : [];
    if (!id || !studyInstanceUID || files.length === 0) continue;
    samples.push({
      id,
      studyInstanceUID,
      patientName: asString(raw.patientName),
      patientID: asString(raw.patientID),
      studyDate: asString(raw.studyDate),
      studyTime: asString(raw.studyTime),
      studyDescription: asString(raw.studyDescription),
      accessionNumber: asString(raw.accessionNumber),
      modalities: Array.isArray(raw.modalities) ? raw.modalities.filter((m): m is string => typeof m === 'string') : [],
      seriesCount: typeof raw.seriesCount === 'number' ? raw.seriesCount : 0,
      imageCount: typeof raw.imageCount === 'number' ? raw.imageCount : files.length,
      files,
    });
  }
  return samples;
}
