import type { DicomInstanceMetadata, ExtractedMetadata } from '@/types/dicom';
import type { IntakeIssueCode } from '@/types/intake';
import type { PixelDataInfo } from './extractMetadata';
import { MEDIA_STORAGE_DIRECTORY_SOP_CLASS } from './tags';
import { getTransferSyntaxName, isNativePixelEncoding, isTransferSyntaxSupported } from './transferSyntax';

export interface AssessmentFailure {
  ok: false;
  code: IntakeIssueCode;
  message: string;
  detail: string | null;
}

export type Assessment = { ok: true; metadata: DicomInstanceMetadata } | AssessmentFailure;

export function fail(code: IntakeIssueCode, message: string, detail: string | null = null): AssessmentFailure {
  return { ok: false, code, message, detail };
}

const SUPPORTED_BITS_ALLOCATED = new Set([1, 8, 16, 32]);

function expectedNativePixelBytes(m: ExtractedMetadata & { rows: number; columns: number }): number {
  const samples = m.samplesPerPixel ?? 1;
  const bits = m.bitsAllocated ?? 16;
  return Math.ceil((m.rows * m.columns * samples * bits * m.numberOfFrames) / 8);
}

/**
 * Decides whether an instance can be displayed by this version of DICOM Desk.
 * Checks run from "what is this file" to "is it intact", so the first failure
 * is the most useful explanation for the user.
 */
export function assessInstance(
  m: ExtractedMetadata,
  pixelData: PixelDataInfo | null,
  /** Byte length of the complete data set that pixel data offsets refer to. */
  dataSetLength: number,
): Assessment {
  if (m.mediaStorageSOPClassUID === MEDIA_STORAGE_DIRECTORY_SOP_CLASS) {
    return fail('dicomdir', 'DICOMDIR index file. Images are read directly from their own files.');
  }

  const { studyInstanceUID, seriesInstanceUID, sopInstanceUID, transferSyntaxUID } = m;
  if (!transferSyntaxUID) {
    return fail('corrupted', 'The file header is incomplete (no transfer syntax).');
  }
  if (!studyInstanceUID || !seriesInstanceUID || !sopInstanceUID) {
    const missing = [
      !studyInstanceUID && 'Study Instance UID',
      !seriesInstanceUID && 'Series Instance UID',
      !sopInstanceUID && 'SOP Instance UID',
    ].filter(Boolean);
    return fail(
      'missing-identifiers',
      'Required identifiers are missing, so the image cannot be organised into a study and series.',
      `Missing: ${missing.join(', ')}`,
    );
  }

  if (!pixelData) {
    return fail(
      'no-pixel-data',
      'Contains no image data (for example a structured report or presentation state).',
      m.modality ? `Modality: ${m.modality}` : null,
    );
  }

  if (!isTransferSyntaxSupported(transferSyntaxUID)) {
    return fail(
      'unsupported-transfer-syntax',
      `Image compression "${getTransferSyntaxName(transferSyntaxUID)}" is not supported.`,
      `Transfer Syntax UID: ${transferSyntaxUID}`,
    );
  }

  if (m.numberOfFrames > 1) {
    return fail(
      'multi-frame',
      `Multi-frame image (${m.numberOfFrames} frames). This version displays single-frame images only.`,
    );
  }

  const { rows, columns } = m;
  if (!rows || !columns || m.bitsAllocated === null || !SUPPORTED_BITS_ALLOCATED.has(m.bitsAllocated)) {
    return fail(
      'invalid-image',
      'Image attributes are missing or invalid (rows, columns or bits allocated).',
      `Rows: ${rows ?? 'none'}, Columns: ${columns ?? 'none'}, Bits Allocated: ${m.bitsAllocated ?? 'none'}`,
    );
  }

  if (pixelData.length !== null) {
    if (pixelData.dataOffset + pixelData.length > dataSetLength) {
      return fail('corrupted', 'The file is truncated: its pixel data is incomplete.');
    }
    if (
      !pixelData.encapsulated &&
      isNativePixelEncoding(transferSyntaxUID) &&
      pixelData.length < expectedNativePixelBytes({ ...m, rows, columns })
    ) {
      return fail('corrupted', 'The pixel data is smaller than the image dimensions require.');
    }
  }

  return {
    ok: true,
    metadata: { ...m, studyInstanceUID, seriesInstanceUID, sopInstanceUID, transferSyntaxUID, rows, columns },
  };
}
