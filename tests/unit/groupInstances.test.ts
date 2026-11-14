import { describe, expect, it } from 'vitest';
import { groupInstances } from '@/lib/dicom/groupInstances';
import { makeInstance } from '../support/instances';

describe('groupInstances', () => {
  it('groups by study and series UID', () => {
    const studies = groupInstances([
      makeInstance({ studyInstanceUID: 'A', seriesInstanceUID: 'A1', seriesNumber: 1 }),
      makeInstance({ studyInstanceUID: 'B', seriesInstanceUID: 'B1', studyDate: '20230101' }),
      makeInstance({ studyInstanceUID: 'A', seriesInstanceUID: 'A2', seriesNumber: 2 }),
      makeInstance({ studyInstanceUID: 'A', seriesInstanceUID: 'A1', seriesNumber: 1, imagePositionPatient: [0, 0, 5] }),
    ]);

    expect(studies.map((s) => s.studyInstanceUID)).toEqual(['A', 'B']);
    const [a, b] = studies;
    expect(a?.series.map((s) => [s.seriesInstanceUID, s.instanceIds.length])).toEqual([
      ['A1', 2],
      ['A2', 1],
    ]);
    expect(b?.series).toHaveLength(1);
  });

  it('keeps series that share a number but differ in UID apart', () => {
    const [study] = groupInstances([
      makeInstance({ seriesInstanceUID: 'X', seriesNumber: 1 }),
      makeInstance({ seriesInstanceUID: 'Y', seriesNumber: 1 }),
    ]);
    expect(study?.series.map((s) => s.seriesInstanceUID)).toEqual(['X', 'Y']);
  });

  it('orders series by number with unnumbered series last', () => {
    const [study] = groupInstances([
      makeInstance({ seriesInstanceUID: 'none', seriesNumber: null }),
      makeInstance({ seriesInstanceUID: 'ten', seriesNumber: 10 }),
      makeInstance({ seriesInstanceUID: 'two', seriesNumber: 2 }),
    ]);
    expect(study?.series.map((s) => s.seriesInstanceUID)).toEqual(['two', 'ten', 'none']);
  });

  it('orders studies newest first with undated studies last', () => {
    const studies = groupInstances([
      makeInstance({ studyInstanceUID: 'old', studyDate: '20200101' }),
      makeInstance({ studyInstanceUID: 'undated', studyDate: null, studyTime: null }),
      makeInstance({ studyInstanceUID: 'new', studyDate: '20240101' }),
    ]);
    expect(studies.map((s) => s.studyInstanceUID)).toEqual(['new', 'old', 'undated']);
  });

  it('sorts images within each series', () => {
    const [study] = groupInstances([
      makeInstance({ sopInstanceUID: 'top', imagePositionPatient: [0, 0, 10], instanceNumber: 2 }),
      makeInstance({ sopInstanceUID: 'bottom', imagePositionPatient: [0, 0, 0], instanceNumber: 1 }),
    ]);
    expect(study?.series[0]).toMatchObject({ instanceIds: ['bottom', 'top'], sortMethod: 'position' });
  });

  it('fills study and series attributes from the first instance that has them', () => {
    const [study] = groupInstances([
      makeInstance({ patientName: null, studyDescription: null, seriesDescription: null, modality: null }),
      makeInstance({ patientName: 'Roe^Rick', studyDescription: 'Head', seriesDescription: 'T1', modality: 'MR' }),
    ]);
    expect(study).toMatchObject({ patientName: 'Roe^Rick', studyDescription: 'Head', modalities: ['MR'] });
    expect(study?.series[0]).toMatchObject({ seriesDescription: 'T1', modality: 'MR' });
  });

  it('reports missing study and series attributes as null', () => {
    const [study] = groupInstances([
      makeInstance({ patientName: null, studyDate: null, modality: null, seriesNumber: null, seriesDescription: null }),
    ]);
    expect(study).toMatchObject({ patientName: null, studyDate: null, modalities: [] });
    expect(study?.series[0]).toMatchObject({ modality: null, seriesNumber: null, seriesDescription: null });
  });

  it('lists each modality in a study once', () => {
    const [study] = groupInstances([
      makeInstance({ seriesInstanceUID: 's1', modality: 'CT' }),
      makeInstance({ seriesInstanceUID: 's2', modality: 'CT' }),
      makeInstance({ seriesInstanceUID: 's3', modality: 'SR' }),
    ]);
    expect(study?.modalities).toEqual(['CT', 'SR']);
  });

  it('returns no studies for no instances', () => {
    expect(groupInstances([])).toEqual([]);
  });
});
