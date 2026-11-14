import type { DicomInstance, DicomSeries, DicomStudy } from '@/types/dicom';
import { sortSeriesInstances } from './sortInstances';

/** Series number ascending (missing last), then description, then UID. */
function compareSeries(a: DicomSeries, b: DicomSeries): number {
  if (a.seriesNumber !== b.seriesNumber) {
    if (a.seriesNumber === null) return 1;
    if (b.seriesNumber === null) return -1;
    return a.seriesNumber - b.seriesNumber;
  }
  return (
    (a.seriesDescription ?? '').localeCompare(b.seriesDescription ?? '') ||
    a.seriesInstanceUID.localeCompare(b.seriesInstanceUID)
  );
}

/** Most recent study first (undated last), then patient name, then UID. */
function compareStudies(a: DicomStudy, b: DicomStudy): number {
  const da = `${a.studyDate ?? ''}${a.studyTime ?? ''}`;
  const db = `${b.studyDate ?? ''}${b.studyTime ?? ''}`;
  if (da !== db) {
    if (!da) return 1;
    if (!db) return -1;
    return db.localeCompare(da);
  }
  return (a.patientName ?? '').localeCompare(b.patientName ?? '') || a.studyInstanceUID.localeCompare(b.studyInstanceUID);
}

/** First non-empty value of a field across instances. */
function firstValue<K extends keyof DicomInstance['metadata']>(
  instances: readonly DicomInstance[],
  key: K,
): DicomInstance['metadata'][K] | null {
  for (const instance of instances) {
    const value = instance.metadata[key];
    if (value !== null && value !== '') return value;
  }
  return null;
}

/**
 * Organises instances into studies (by Study Instance UID) and series (by
 * Series Instance UID), with each series' images in display order.
 *
 * Study- and series-level attributes are taken from the first instance that
 * has them, because individual files sometimes omit optional attributes.
 */
export function groupInstances(instances: Iterable<DicomInstance>): DicomStudy[] {
  const studies = new Map<string, Map<string, DicomInstance[]>>();
  for (const instance of instances) {
    const { studyInstanceUID, seriesInstanceUID } = instance.metadata;
    let seriesMap = studies.get(studyInstanceUID);
    if (!seriesMap) studies.set(studyInstanceUID, (seriesMap = new Map()));
    const list = seriesMap.get(seriesInstanceUID);
    if (list) list.push(instance);
    else seriesMap.set(seriesInstanceUID, [instance]);
  }

  const result: DicomStudy[] = [];
  for (const [studyInstanceUID, seriesMap] of studies) {
    const studyInstances = [...seriesMap.values()].flat();
    const series: DicomSeries[] = [];
    for (const [seriesInstanceUID, seriesInstances] of seriesMap) {
      const sorted = sortSeriesInstances(seriesInstances);
      series.push({
        seriesInstanceUID,
        studyInstanceUID,
        modality: firstValue(seriesInstances, 'modality'),
        seriesDescription: firstValue(seriesInstances, 'seriesDescription'),
        seriesNumber: firstValue(seriesInstances, 'seriesNumber'),
        instanceIds: sorted.instances.map((i) => i.id),
        sortMethod: sorted.method,
      });
    }
    series.sort(compareSeries);

    result.push({
      studyInstanceUID,
      patientName: firstValue(studyInstances, 'patientName'),
      patientID: firstValue(studyInstances, 'patientID'),
      studyDate: firstValue(studyInstances, 'studyDate'),
      studyTime: firstValue(studyInstances, 'studyTime'),
      studyDescription: firstValue(studyInstances, 'studyDescription'),
      accessionNumber: firstValue(studyInstances, 'accessionNumber'),
      modalities: [...new Set(series.map((s) => s.modality).filter((m): m is string => m !== null))].sort(),
      series,
    });
  }
  return result.sort(compareStudies);
}
