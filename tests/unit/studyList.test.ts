import { describe, expect, it } from 'vitest';
import { groupInstances } from '@/lib/dicom/groupInstances';
import {
  buildStudyRows,
  filterStudyRows,
  parseSampleManifest,
  sortStudyRows,
  type StudyRow,
} from '@/lib/studyList';
import type { SampleStudy } from '@/types/samples';
import { makeInstance } from '../support/instances';

const sample: SampleStudy = {
  id: 'chest-ct',
  studyInstanceUID: 'S-CT',
  patientName: 'PHANTOM^ALPHA',
  patientID: 'DD-0001',
  studyDate: '20240315',
  studyTime: '093000',
  studyDescription: 'Synthetic chest phantom',
  accessionNumber: 'CT-ACC',
  modalities: ['CT'],
  seriesCount: 2,
  imageCount: 49,
  files: ['chest-ct/IM1'],
};

const studies = groupInstances([
  makeInstance({ studyInstanceUID: 'MR1', seriesInstanceUID: 'a', patientName: 'Roe^Rick', studyDate: '20230101', modality: 'MR', studyDescription: 'Head' }),
  makeInstance({ studyInstanceUID: 'MR1', seriesInstanceUID: 'a', patientName: 'Roe^Rick', studyDate: '20230101', modality: 'MR', imagePositionPatient: [0, 0, 5] }),
  makeInstance({ studyInstanceUID: 'MR1', seriesInstanceUID: 'b', patientName: 'Roe^Rick', studyDate: '20230101', modality: 'MR' }),
  makeInstance({ studyInstanceUID: 'X', seriesInstanceUID: 'c', patientName: null, patientID: null, studyDate: null, studyTime: null, studyDescription: null, modality: 'DX' }),
]);

const keys = (rows: StudyRow[]) => rows.map((r) => r.key);

describe('buildStudyRows', () => {
  it('lists loaded studies with counts and formatted names, plus samples', () => {
    const rows = buildStudyRows(studies, [sample]);
    expect(keys(rows)).toEqual(['study:MR1', 'study:X', 'sample:chest-ct']);
    expect(rows[0]).toMatchObject({ kind: 'loaded', patientName: 'Roe, Rick', seriesCount: 2, imageCount: 3, sampleId: null });
    expect(rows[2]).toMatchObject({ kind: 'sample', patientName: 'PHANTOM, ALPHA', seriesCount: 2, imageCount: 49 });
  });

  it('hides a sample once the same study is loaded, and remembers where it came from', () => {
    const loadedSample = groupInstances([makeInstance({ studyInstanceUID: 'S-CT' })]);
    const rows = buildStudyRows(loadedSample, [sample]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: 'loaded', sampleId: 'chest-ct' });
  });
});

describe('filterStudyRows', () => {
  const rows = buildStudyRows(studies, [sample]);

  it('matches patient, ID, description, accession and modality, ignoring case', () => {
    expect(keys(filterStudyRows(rows, 'rick'))).toEqual(['study:MR1']);
    expect(keys(filterStudyRows(rows, 'dd-0001'))).toEqual(['sample:chest-ct']);
    expect(keys(filterStudyRows(rows, 'chest'))).toEqual(['sample:chest-ct']);
    expect(keys(filterStudyRows(rows, 'ct-acc'))).toEqual(['sample:chest-ct']);
    expect(keys(filterStudyRows(rows, 'dx'))).toEqual(['study:X']);
  });

  it('requires every word to match and returns everything for an empty query', () => {
    expect(keys(filterStudyRows(rows, 'phantom ct'))).toEqual(['sample:chest-ct']);
    expect(keys(filterStudyRows(rows, 'phantom mr'))).toEqual([]);
    expect(filterStudyRows(rows, '   ')).toHaveLength(3);
  });
});

describe('sortStudyRows', () => {
  const rows = buildStudyRows(studies, [sample]);

  it('sorts by date, newest first by default direction, undated last', () => {
    expect(keys(sortStudyRows(rows, { key: 'studyDate', direction: 'desc' }))).toEqual([
      'sample:chest-ct',
      'study:MR1',
      'study:X',
    ]);
    expect(keys(sortStudyRows(rows, { key: 'studyDate', direction: 'asc' }))).toEqual([
      'study:MR1',
      'sample:chest-ct',
      'study:X',
    ]);
  });

  it('sorts text naturally and numbers numerically', () => {
    expect(keys(sortStudyRows(rows, { key: 'patientName', direction: 'asc' }))).toEqual([
      'sample:chest-ct',
      'study:MR1',
      'study:X',
    ]);
    expect(keys(sortStudyRows(rows, { key: 'imageCount', direction: 'desc' }))).toEqual([
      'sample:chest-ct',
      'study:MR1',
      'study:X',
    ]);
  });

  it('does not mutate its input', () => {
    const before = keys(rows);
    sortStudyRows(rows, { key: 'imageCount', direction: 'asc' });
    expect(keys(rows)).toEqual(before);
  });
});

describe('parseSampleManifest', () => {
  it('reads valid samples and drops malformed ones', () => {
    const parsed = parseSampleManifest({
      samples: [
        { ...sample },
        { id: 'no-files', studyInstanceUID: 'Y', files: [] },
        { id: 'no-uid', files: ['a'] },
        'nonsense',
      ],
    });
    expect(parsed).toEqual([sample]);
  });

  it('tolerates missing optional fields and broken input', () => {
    expect(parseSampleManifest({ samples: [{ id: 'x', studyInstanceUID: 'U', files: ['x/1', 'x/2'] }] })[0]).toMatchObject({
      patientName: null,
      modalities: [],
      seriesCount: 0,
      imageCount: 2,
    });
    expect(parseSampleManifest(null)).toEqual([]);
    expect(parseSampleManifest({ samples: 'no' })).toEqual([]);
  });
});
