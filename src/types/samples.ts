/**
 * A sample study shipped with the app (public/samples/manifest.json).
 * Its files are fetched from the app's own origin when it is opened.
 */
export interface SampleStudy {
  id: string;
  studyInstanceUID: string;
  patientName: string | null;
  patientID: string | null;
  studyDate: string | null;
  studyTime: string | null;
  studyDescription: string | null;
  accessionNumber: string | null;
  modalities: string[];
  seriesCount: number;
  imageCount: number;
  /** Paths relative to /samples/. */
  files: string[];
}
