import { fail, type Assessment } from '@/lib/dicom/assessInstance';
import { describeParseError, parseDicomFile } from '@/lib/dicom/parseDicomFile';
import type { DicomInstance } from '@/types/dicom';
import type {
  FileOrigin,
  IntakeBatchResult,
  IntakeFile,
  IntakeIssue,
  IntakeIssueCode,
  IntakeIssueSeverity,
  IntakeProgress,
} from '@/types/intake';
import { isSystemFile } from './collectFiles';
import { expandArchives } from './expandArchives';

const SEVERITY: Record<IntakeIssueCode, IntakeIssueSeverity> = {
  'empty-file': 'error',
  'read-failed': 'error',
  'not-dicom': 'error',
  corrupted: 'error',
  'missing-identifiers': 'error',
  'invalid-image': 'error',
  'no-pixel-data': 'unsupported',
  'multi-frame': 'unsupported',
  'unsupported-transfer-syntax': 'unsupported',
  dicomdir: 'skipped',
  duplicate: 'skipped',
  'archive-unreadable': 'error',
  'archive-entry-unsupported': 'unsupported',
};

export interface IntakeOptions {
  /** SOP Instance UIDs already in the dataset; matching files are duplicates. */
  knownInstanceIds?: ReadonlySet<string>;
  /** Stores an accepted File and returns its id. Not called for rejected files. */
  /** Hands an accepted file to its source and returns its id. Not called for rejected files. */
  registerFile: (file: File, relativePath: string | null, origin?: FileOrigin, sopInstanceUID?: string) => string;
  onProgress?: (progress: IntakeProgress) => void;
  signal?: AbortSignal;
  /** Files read in parallel. Reading is I/O bound; parsing a header is fast. */
  concurrency?: number;
  parse?: (file: File) => Promise<Assessment>;
}

let issueSequence = 0;

const issueSource = ({ file, relativePath }: IntakeFile) => ({ fileName: file.name, relativePath });

function createIssue(
  { fileName, relativePath }: { fileName: string; relativePath: string | null },
  code: IntakeIssueCode,
  message: string,
  detail: string | null,
): IntakeIssue {
  return {
    id: `issue-${++issueSequence}`,
    fileName,
    relativePath,
    code,
    severity: SEVERITY[code],
    message,
    detail,
  };
}

/**
 * Inspects a batch of files and returns the displayable instances plus an
 * issue for every file that was rejected or skipped.
 *
 * Files are parsed concurrently, but results are resolved in input order so
 * duplicate handling is deterministic: the first copy of an image wins.
 * ZIP archives are expanded first; their files are read like any others.
 * An aborted run returns no instances and registers no files.
 */
export async function runIntake(input: readonly IntakeFile[], options: IntakeOptions): Promise<IntakeBatchResult> {
  const {
    registerFile,
    onProgress,
    signal,
    knownInstanceIds = new Set<string>(),
    concurrency = 6,
    parse = parseDicomFile,
  } = options;

  const selected = input.filter((entry) => !isSystemFile(entry.file.name));
  // ZIP archives are replaced by the files inside them.
  const expanded = await expandArchives(selected, {
    signal,
    onProgress: (processed, total) => onProgress?.({ phase: 'extracting', processed, total }),
  });
  if (expanded.aborted || signal?.aborted) {
    return { instances: [], issues: [], ignoredCount: 0, aborted: true };
  }
  const files = expanded.files.filter((entry) => !isSystemFile(entry.file.name));
  const ignoredCount = input.length - selected.length + expanded.ignoredCount + expanded.files.length - files.length;
  const outcomes = new Array<Assessment>(files.length);
  let nextIndex = 0;
  let processed = 0;

  onProgress?.({ phase: 'reading', processed, total: files.length });

  const work = async () => {
    while (!signal?.aborted) {
      const index = nextIndex++;
      const entry = files[index];
      if (!entry) return;
      try {
        outcomes[index] = await parse(entry.file);
      } catch (error) {
        outcomes[index] = fail(
          'corrupted',
          'An unexpected error occurred while reading this file.',
          describeParseError(error),
        );
      }
      processed++;
      onProgress?.({ phase: 'reading', processed, total: files.length });
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, work));

  if (signal?.aborted) {
    return { instances: [], issues: [], ignoredCount, aborted: true };
  }

  const instances: DicomInstance[] = [];
  const issues: IntakeIssue[] = expanded.issues.map((issue) =>
    createIssue(issue, issue.code, issue.message, issue.detail),
  );
  const acceptedInBatch = new Map<string, string>();

  files.forEach((entry, index) => {
    const outcome = outcomes[index];
    if (!outcome) return;
    if (!outcome.ok) {
      issues.push(createIssue(issueSource(entry), outcome.code, outcome.message, outcome.detail));
      return;
    }

    const uid = outcome.metadata.sopInstanceUID;
    const detail = `SOP Instance UID: ${uid}`;
    if (knownInstanceIds.has(uid)) {
      issues.push(createIssue(issueSource(entry), 'duplicate', 'Duplicate: this image is already loaded.', detail));
      return;
    }
    const firstCopy = acceptedInBatch.get(uid);
    if (firstCopy !== undefined) {
      issues.push(createIssue(issueSource(entry), 'duplicate', `Duplicate of "${firstCopy}" in this selection.`, detail));
      return;
    }

    acceptedInBatch.set(uid, entry.relativePath ?? entry.file.name);
    instances.push({
      id: uid,
      fileId: registerFile(entry.file, entry.relativePath, entry.origin, uid),
      fileName: entry.file.name,
      relativePath: entry.relativePath,
      fileSize: entry.file.size,
      metadata: outcome.metadata,
    });
  });

  return { instances, issues, ignoredCount, aborted: false };
}
