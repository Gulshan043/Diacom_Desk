/**
 * Domain models for DICOM data handled by DICOM Desk.
 *
 * These are plain, serialisable objects. They never contain pixel data or
 * File/ArrayBuffer references, so they are safe to keep in application state.
 * The original File for an instance is looked up through `fileId` in the
 * file source that owns it (see src/lib/sources).
 */

export type Vec3 = readonly [number, number, number];

/** Row direction cosines followed by column direction cosines. */
export type Orientation = readonly [number, number, number, number, number, number];

/**
 * Header attributes as read from a DICOM P10 file, before validation.
 * Every attribute is nullable: real-world files are frequently incomplete.
 */
export interface ExtractedMetadata {
  // Identity
  sopInstanceUID: string | null;
  sopClassUID: string | null;
  mediaStorageSOPClassUID: string | null;
  studyInstanceUID: string | null;
  seriesInstanceUID: string | null;
  frameOfReferenceUID: string | null;
  transferSyntaxUID: string | null;
  specificCharacterSet: string | null;

  // Patient
  patientName: string | null;
  patientID: string | null;
  patientBirthDate: string | null;
  patientSex: string | null;
  /** Patient's Age as stored, e.g. "045Y". */
  patientAge: string | null;

  // Study
  studyDate: string | null;
  studyTime: string | null;
  studyDescription: string | null;
  studyID: string | null;
  accessionNumber: string | null;
  /** Referring Physician's Name, a person name (Family^Given). */
  referringPhysicianName: string | null;

  // Series
  modality: string | null;
  seriesDescription: string | null;
  seriesNumber: number | null;
  seriesDate: string | null;
  seriesTime: string | null;
  bodyPartExamined: string | null;
  protocolName: string | null;
  manufacturer: string | null;

  // Image
  instanceNumber: number | null;
  acquisitionNumber: number | null;
  imageType: string[];
  rows: number | null;
  columns: number | null;
  numberOfFrames: number;
  samplesPerPixel: number | null;
  photometricInterpretation: string | null;
  bitsAllocated: number | null;
  bitsStored: number | null;
  pixelRepresentation: number | null;
  /** [row spacing, column spacing] in mm (DICOM PixelSpacing order). */
  pixelSpacing: readonly [number, number] | null;
  sliceThickness: number | null;
  /** Peak kilovoltage (CT, X-ray). */
  kvp: number | null;
  sliceLocation: number | null;
  imagePositionPatient: Vec3 | null;
  imageOrientationPatient: Orientation | null;
  windowCenter: number[];
  windowWidth: number[];
  rescaleIntercept: number | null;
  rescaleSlope: number | null;
}

/**
 * Metadata of an instance that passed validation: the identifiers needed to
 * organise it and the attributes needed to display it are guaranteed.
 */
export type DicomInstanceMetadata = Omit<
  ExtractedMetadata,
  | 'sopInstanceUID'
  | 'studyInstanceUID'
  | 'seriesInstanceUID'
  | 'transferSyntaxUID'
  | 'rows'
  | 'columns'
> & {
  sopInstanceUID: string;
  studyInstanceUID: string;
  seriesInstanceUID: string;
  transferSyntaxUID: string;
  rows: number;
  columns: number;
};

export interface DicomInstance {
  /** Stable key for the instance: its SOP Instance UID. */
  id: string;
  /** The file behind the instance, served by its source: `<sourceId>:<n>` (see src/lib/sources). */
  fileId: string;
  fileName: string;
  /** Path relative to the dropped/selected folder, when known. */
  relativePath: string | null;
  fileSize: number;
  metadata: DicomInstanceMetadata;
}

/**
 * How a series' images were ordered:
 * - position: by Image Position (Patient) along the slice normal
 * - instance-number: geometry incomplete or inconsistent; by Instance Number
 * - file-name: neither is available
 */
export type SliceSortMethod = 'position' | 'instance-number' | 'file-name';

export interface DicomSeries {
  seriesInstanceUID: string;
  studyInstanceUID: string;
  modality: string | null;
  seriesDescription: string | null;
  seriesNumber: number | null;
  /** Instance ids in display order. */
  instanceIds: string[];
  sortMethod: SliceSortMethod;
}

export interface DicomStudy {
  studyInstanceUID: string;
  patientName: string | null;
  patientID: string | null;
  studyDate: string | null;
  studyTime: string | null;
  studyDescription: string | null;
  accessionNumber: string | null;
  modalities: string[];
  series: DicomSeries[];
}
