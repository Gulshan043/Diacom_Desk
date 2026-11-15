import { describe, expect, it } from 'vitest';
import { groupInstances } from '@/lib/dicom/groupInstances';
import { buildStudyRows, filterStudyRows, sortStudyRows, type StudyRow } from '@/lib/studyList';
import { makeInstance } from '../support/instances';

const studies = groupInstances([
  makeInstance({ studyInstanceUID: 'MR1', seriesInstanceUID: 'a', patientName: 'Roe^Rick', patientID: 'P-7', studyDate: '20230101', modality: 'MR', studyDescription: 'Head' }),
  makeInstance({ studyInstanceUID: 'MR1', seriesInstanceUID: 'a', patientName: 'Roe^Rick', studyDate: '20230101', modality: 'MR', imagePositionPatient: [0, 0, 5] }),
  makeInstance({ studyInstanceUID: 'MR1', seriesInstanceUID: 'b', patientName: 'Roe^Rick', studyDate: '20230101', modality: 'MR' }),
  makeInstance({ studyInstanceUID: 'CT1', seriesInstanceUID: 'c', patientName: 'Doe^Jane', patientID: 'P-1', studyDate: '20240315', studyTime: '093000', modality: 'CT', studyDescription: 'Chest', accessionNumber: 'ACC-9' }),
  makeInstance({ studyInstanceUID: 'CT1', seriesInstanceUID: 'd', patientName: 'Doe^Jane', studyDate: '20240315', modality: 'PT' }),
  makeInstance({ studyInstanceUID: 'X', seriesInstanceUID: 'e', patientName: null, patientID: null, studyDate: null, studyTime: null, studyDescription: null, modality: 'DX' }),
]);

const keys = (rows: StudyRow[]) => rows.map((r) => r.key);

describe('buildStudyRows', () => {
  it('makes one row per loaded study, with formatted names and counts', () => {
    const rows = buildStudyRows(studies);
    expect(rows).toHaveLength(3);
    expect(rows.find((r) => r.key === 'MR1')).toMatchObject({ patientName: 'Roe, Rick', seriesCount: 2, imageCount: 3 });
    // Every series of a study counts, e.g. a PET/CT with CT and PT series.
    expect(rows.find((r) => r.key === 'CT1')).toMatchObject({ modalities: ['CT', 'PT'], seriesCount: 2, imageCount: 2 });
  });

  it('returns no rows without studies', () => {
    expect(buildStudyRows([])).toEqual([]);
  });
});

describe('filterStudyRows', () => {
  const rows = buildStudyRows(studies);

  it('matches patient, ID, description, accession and modality, ignoring case', () => {
    expect(keys(filterStudyRows(rows, 'rick'))).toEqual(['MR1']);
    expect(keys(filterStudyRows(rows, 'p-1'))).toEqual(['CT1']);
    expect(keys(filterStudyRows(rows, 'chest'))).toEqual(['CT1']);
    expect(keys(filterStudyRows(rows, 'acc-9'))).toEqual(['CT1']);
    expect(keys(filterStudyRows(rows, 'pt'))).toEqual(['CT1']);
  });

  it('requires every word to match and returns everything for an empty query', () => {
    expect(keys(filterStudyRows(rows, 'jane ct'))).toEqual(['CT1']);
    expect(keys(filterStudyRows(rows, 'jane mr'))).toEqual([]);
    expect(filterStudyRows(rows, '   ')).toHaveLength(3);
  });
});

describe('sortStudyRows', () => {
  const rows = buildStudyRows(studies);

  it('sorts by date in either direction, undated last', () => {
    expect(keys(sortStudyRows(rows, { key: 'studyDate', direction: 'desc' }))).toEqual(['CT1', 'MR1', 'X']);
    expect(keys(sortStudyRows(rows, { key: 'studyDate', direction: 'asc' }))).toEqual(['MR1', 'CT1', 'X']);
  });

  it('sorts text naturally and numbers numerically', () => {
    expect(keys(sortStudyRows(rows, { key: 'patientName', direction: 'asc' }))).toEqual(['CT1', 'MR1', 'X']);
    expect(keys(sortStudyRows(rows, { key: 'imageCount', direction: 'desc' }))).toEqual(['MR1', 'CT1', 'X']);
  });

  it('does not mutate its input', () => {
    const before = keys(rows);
    sortStudyRows(rows, { key: 'imageCount', direction: 'asc' });
    expect(keys(rows)).toEqual(before);
  });
});
