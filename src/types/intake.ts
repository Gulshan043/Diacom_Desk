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

/** A file handed to the intake pipeline, with its folder-relative path if known. */
export interface IntakeFile {
  file: File;
  relativePath: string | null;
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
