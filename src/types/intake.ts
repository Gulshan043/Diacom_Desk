import type { DicomInstance } from './dicom';

/** Why a file was not added to the dataset. */
export type IntakeIssueCode =
  | 'empty-file'
  | 'read-failed'
  | 'not-dicom'
  | 'corrupted'
  | 'missing-identifiers'
  | 'invalid-image'
  | 'no-pixel-data'
  | 'multi-frame'
  | 'unsupported-transfer-syntax'
  | 'dicomdir'
  | 'duplicate'
  | 'archive-unreadable'
  | 'archive-entry-unsupported';

/**
 * - error: the file is broken or is not DICOM.
 * - unsupported: valid DICOM that this version cannot display.
 * - skipped: intentionally ignored (duplicates, index files).
 */
export type IntakeIssueSeverity = 'error' | 'unsupported' | 'skipped';

export interface IntakeIssue {
  id: string;
  fileName: string;
  relativePath: string | null;
  code: IntakeIssueCode;
  severity: IntakeIssueSeverity;
  /** Short, user-facing explanation. */
  message: string;
  /** Optional technical context (e.g. the transfer syntax UID). */
  detail: string | null;
}

/** An entry of a ZIP archive, as listed in its central directory (see src/lib/intake/zip.ts). */
export interface ZipEntryLocation {
  path: string;
  method: number;
  encrypted: boolean;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

/**
 * Where a file was found among handles the user picked (File System Access
 * API), so it can be read again after a reload without copying it:
 * root = index of the picked file or folder, path = names below a picked
 * folder (empty for a picked file), entry = the ZIP entry when the file was
 * inside an archive. size and lastModified are those of the file on disk (the
 * archive, for an entry), to notice when it has changed since the import.
 */
export interface FileOrigin {
  root: number;
  path: string[];
  size: number;
  lastModified: number;
  entry?: ZipEntryLocation;
}

/** A file handed to the intake pipeline, with its folder-relative path if known. */
export interface IntakeFile {
  file: File;
  relativePath: string | null;
  /** Set when the file came from a File System Access handle and can be reopened later. */
  origin?: FileOrigin;
}

export interface IntakeProgress {
  /** Extracting files from ZIP archives, then reading DICOM headers. */
  phase: IntakePhase;
  processed: number;
  total: number;
}

export type IntakePhase = 'extracting' | 'reading';

export interface IntakeBatchResult {
  instances: DicomInstance[];
  issues: IntakeIssue[];
  /** Files skipped without inspection (OS metadata files such as .DS_Store). */
  ignoredCount: number;
  aborted: boolean;
}
