import type { IntakeFile, IntakeIssueCode } from '@/types/intake';
import { isSystemFile } from './collectFiles';
import { ZipError, extractZipEntry, isZipFile, readZipEntries, type ZipEntry } from './zip';

export interface ArchiveIssue {
  fileName: string;
  relativePath: string | null;
  code: IntakeIssueCode;
  message: string;
  detail: string | null;
}

export interface ExpandedFiles {
  /** The input with each ZIP archive replaced by the files inside it, in order. */
  files: IntakeFile[];
  issues: ArchiveIssue[];
  /** Operating-system files inside archives (e.g. macOS __MACOSX folders), skipped silently. */
  ignoredCount: number;
  aborted: boolean;
}

/** Folder metadata that macOS archivers add next to the real files. */
function isArchiveJunk(path: string): boolean {
  const segments = path.split('/');
  return segments.includes('__MACOSX') || isSystemFile(segments.at(-1) ?? '');
}

function fileNameOf(path: string): string {
  return path.split('/').at(-1) || path;
}

const describe = (error: unknown) => (error instanceof Error ? error.message : String(error));

/**
 * Replaces ZIP archives in a selection by the files they contain. Each entry
 * becomes its own File, named by its path inside the archive, so the rest of
 * the pipeline treats it like any other file. Archives inside archives are not
 * opened. Other files pass through untouched.
 */
export async function expandArchives(
  input: readonly IntakeFile[],
  {
    signal,
    onProgress,
  }: { signal?: AbortSignal; onProgress?: (extracted: number, total: number) => void } = {},
): Promise<ExpandedFiles> {
  const issues: ArchiveIssue[] = [];
  let ignoredCount = 0;

  // List every archive first, so progress covers all of their entries.
  const listings = new Map<IntakeFile, ZipEntry[]>();
  for (const source of input) {
    if (signal?.aborted) break;
    if (!isZipFile(source.file)) continue;
    try {
      const entries = await readZipEntries(source.file);
      listings.set(
        source,
        entries.filter((entry) => {
          const junk = isArchiveJunk(entry.path);
          if (junk) ignoredCount++;
          return !junk;
        }),
      );
    } catch (error) {
      listings.set(source, []);
      issues.push({
        fileName: source.file.name,
        relativePath: source.relativePath,
        code: 'archive-unreadable',
        message: 'This ZIP archive could not be opened.',
        detail: error instanceof ZipError ? error.message : describe(error),
      });
    }
  }

  if (listings.size === 0 || signal?.aborted) {
    return { files: [...input], issues, ignoredCount, aborted: signal?.aborted ?? false };
  }

  const total = [...listings.values()].reduce((n, entries) => n + entries.length, 0);
  let extracted = 0;
  onProgress?.(extracted, total);

  const files: IntakeFile[] = [];
  for (const source of input) {
    const entries = listings.get(source);
    if (!entries) {
      files.push(source);
      continue;
    }
    const archivePath = source.relativePath ?? source.file.name;
    for (const entry of entries) {
      if (signal?.aborted) return { files: [], issues: [], ignoredCount, aborted: true };
      const relativePath = `${archivePath}/${entry.path}`;
      const fileName = fileNameOf(entry.path);
      try {
        const data = await extractZipEntry(source.file, entry);
        files.push({
          file: new File([data], fileName, { lastModified: source.file.lastModified }),
          relativePath,
          // Reopened later from the archive itself: no extracted copy is kept.
          ...(source.origin && { origin: { ...source.origin, entry: { ...entry } } }),
        });
      } catch (error) {
        const unsupported = entry.encrypted || (entry.method !== 0 && entry.method !== 8);
        issues.push({
          fileName,
          relativePath,
          code: unsupported ? 'archive-entry-unsupported' : 'corrupted',
          message: unsupported
            ? 'This file inside the ZIP archive cannot be extracted.'
            : 'This file inside the ZIP archive is damaged.',
          detail: describe(error),
        });
      }
      extracted++;
      onProgress?.(extracted, total);
    }
  }

  return { files, issues, ignoredCount, aborted: false };
}
