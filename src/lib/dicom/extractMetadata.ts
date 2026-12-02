import type { DataSet } from 'dicom-parser';
import type { ExtractedMetadata, Orientation, Vec3 } from '@/types/dicom';
import { createDataSetReader } from './dataSetReader';
import { Tag } from './tags';

const UNDEFINED_LENGTH = 0xffffffff;

export interface PixelDataInfo {
  /** Pixel data is stored as encapsulated fragments (compressed syntaxes). */
  encapsulated: boolean;
  /** Byte offset of the value within the file; for native data, `length` bytes follow. */
  dataOffset: number;
  /** Value length in bytes, or null for undefined length. */
  length: number | null;
}

function toPair(values: number[]): readonly [number, number] | null {
  const [a, b] = values;
  return a !== undefined && b !== undefined ? [a, b] : null;
}

function toVec3(values: number[]): Vec3 | null {
  const [x, y, z] = values;
  return x !== undefined && y !== undefined && z !== undefined ? [x, y, z] : null;
}

function toOrientation(values: number[]): Orientation | null {
  const row = toVec3(values.slice(0, 3));
  const column = toVec3(values.slice(3, 6));
  return row && column ? [...row, ...column] : null;
}

/**
 * Reads the attributes DICOM Desk uses from a parsed data set.
 * Never throws for missing attributes; they read as null.
 */
export function extractMetadata(dataSet: DataSet): ExtractedMetadata {
  const r = createDataSetReader(dataSet);

  const pixelSpacing = toPair(r.floats(Tag.PixelSpacing));
  const frames = r.int(Tag.NumberOfFrames);

  return {
    sopInstanceUID: r.string(Tag.SOPInstanceUID) ?? r.string(Tag.MediaStorageSOPInstanceUID),
    sopClassUID: r.string(Tag.SOPClassUID) ?? r.string(Tag.MediaStorageSOPClassUID),
    mediaStorageSOPClassUID: r.string(Tag.MediaStorageSOPClassUID),
    studyInstanceUID: r.string(Tag.StudyInstanceUID),
    seriesInstanceUID: r.string(Tag.SeriesInstanceUID),
    frameOfReferenceUID: r.string(Tag.FrameOfReferenceUID),
    transferSyntaxUID: r.string(Tag.TransferSyntaxUID),
    specificCharacterSet: r.string(Tag.SpecificCharacterSet),

    patientName: r.text(Tag.PatientName),
    patientID: r.text(Tag.PatientID),
    patientBirthDate: r.string(Tag.PatientBirthDate),
    patientSex: r.string(Tag.PatientSex),
    patientAge: r.string(Tag.PatientAge),

    studyDate: r.string(Tag.StudyDate),
    studyTime: r.string(Tag.StudyTime),
    studyDescription: r.text(Tag.StudyDescription),
    studyID: r.text(Tag.StudyID),
    accessionNumber: r.text(Tag.AccessionNumber),
    referringPhysicianName: r.text(Tag.ReferringPhysicianName),

    modality: r.string(Tag.Modality),
    seriesDescription: r.text(Tag.SeriesDescription),
    seriesNumber: r.int(Tag.SeriesNumber),
    seriesDate: r.string(Tag.SeriesDate),
    seriesTime: r.string(Tag.SeriesTime),
    bodyPartExamined: r.string(Tag.BodyPartExamined),
    protocolName: r.text(Tag.ProtocolName),
    manufacturer: r.text(Tag.Manufacturer),

    instanceNumber: r.int(Tag.InstanceNumber),
    acquisitionNumber: r.int(Tag.AcquisitionNumber),
    imageType: r.strings(Tag.ImageType),
    rows: r.uint16(Tag.Rows),
    columns: r.uint16(Tag.Columns),
    numberOfFrames: frames !== null && frames > 0 ? frames : 1,
    samplesPerPixel: r.uint16(Tag.SamplesPerPixel),
    photometricInterpretation: r.string(Tag.PhotometricInterpretation),
    bitsAllocated: r.uint16(Tag.BitsAllocated),
    bitsStored: r.uint16(Tag.BitsStored),
    pixelRepresentation: r.uint16(Tag.PixelRepresentation),
    pixelSpacing: pixelSpacing && pixelSpacing[0] > 0 && pixelSpacing[1] > 0 ? pixelSpacing : null,
    sliceThickness: r.float(Tag.SliceThickness),
    kvp: r.float(Tag.KVP),
    sliceLocation: r.float(Tag.SliceLocation),
    imagePositionPatient: toVec3(r.floats(Tag.ImagePositionPatient)),
    imageOrientationPatient: toOrientation(r.floats(Tag.ImageOrientationPatient)),
    windowCenter: r.floats(Tag.WindowCenter),
    windowWidth: r.floats(Tag.WindowWidth),
    rescaleIntercept: r.float(Tag.RescaleIntercept),
    rescaleSlope: r.float(Tag.RescaleSlope),
  };
}

/** Describes the top-level Pixel Data element, or null when there is none. */
export function describePixelData(dataSet: DataSet): PixelDataInfo | null {
  const element = dataSet.elements[Tag.PixelData];
  if (!element) return null;
  const undefinedLength = element.hadUndefinedLength === true || element.length === UNDEFINED_LENGTH;
  return {
    encapsulated: undefinedLength || element.encapsulatedPixelData === true,
    dataOffset: element.dataOffset,
    length: undefinedLength ? null : element.length,
  };
}
