import type { DicomInstance, DicomInstanceMetadata } from '@/types/dicom';

const BASE: DicomInstanceMetadata = {
  sopInstanceUID: '2.25.1',
  sopClassUID: '1.2.840.10008.5.1.4.1.1.2',
  mediaStorageSOPClassUID: '1.2.840.10008.5.1.4.1.1.2',
  studyInstanceUID: '2.25.100',
  seriesInstanceUID: '2.25.200',
  frameOfReferenceUID: null,
  transferSyntaxUID: '1.2.840.10008.1.2.1',
  specificCharacterSet: null,
  patientName: 'Doe^Jane',
  patientID: 'PID-1',
  patientBirthDate: null,
  patientSex: null,
  patientAge: null,
  studyDate: '20240315',
  studyTime: '120000',
  studyDescription: 'CT Chest',
  studyID: null,
  accessionNumber: null,
  referringPhysicianName: null,
  modality: 'CT',
  seriesDescription: 'Axial',
  seriesNumber: 1,
  seriesDate: null,
  seriesTime: null,
  bodyPartExamined: null,
  protocolName: null,
  manufacturer: null,
  instanceNumber: 1,
  acquisitionNumber: null,
  imageType: [],
  rows: 4,
  columns: 4,
  numberOfFrames: 1,
  samplesPerPixel: 1,
  photometricInterpretation: 'MONOCHROME2',
  bitsAllocated: 16,
  bitsStored: 12,
  pixelRepresentation: 0,
  pixelSpacing: [1, 1],
  sliceThickness: 1,
  kvp: null,
  sliceLocation: null,
  imagePositionPatient: [0, 0, 0],
  imageOrientationPatient: [1, 0, 0, 0, 1, 0],
  windowCenter: [],
  windowWidth: [],
  rescaleIntercept: null,
  rescaleSlope: null,
};

let counter = 0;

/** A validated instance with sensible defaults; `id` defaults to a unique UID. */
export function makeInstance(
  metadata: Partial<DicomInstanceMetadata> = {},
  file: Partial<Pick<DicomInstance, 'fileName' | 'relativePath'>> = {},
): DicomInstance {
  const sopInstanceUID = metadata.sopInstanceUID ?? `2.25.9${++counter}`;
  return {
    id: sopInstanceUID,
    fileId: `file-${sopInstanceUID}`,
    fileName: file.fileName ?? `${sopInstanceUID}.dcm`,
    relativePath: file.relativePath ?? null,
    fileSize: 1024,
    metadata: { ...BASE, ...metadata, sopInstanceUID },
  };
}
