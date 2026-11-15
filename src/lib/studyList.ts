import { formatPersonName } from '@/lib/dicom/format';
import type { DicomStudy } from '@/types/dicom';

/** One row of the study list: a study the user has loaded. */
export interface StudyRow {
  key: string;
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

export function buildStudyRows(studies: readonly DicomStudy[]): StudyRow[] {
  return studies.map((study) => ({
    key: study.studyInstanceUID,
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
  }));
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
