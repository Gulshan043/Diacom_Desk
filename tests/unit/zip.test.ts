import { describe, expect, it, vi } from 'vitest';
import { expandArchives } from '@/lib/intake/expandArchives';
import { runIntake } from '@/lib/intake/runIntake';
import { ZipError, extractZipEntry, isZipFile, readZipEntries } from '@/lib/intake/zip';
import type { IntakeFile } from '@/types/intake';
import { writeDicom } from '../support/dicomWriter';
import { imageElements } from '../support/fixtures';
import { writeZip } from '../support/zipWriter';

const zipFile = (bytes: Uint8Array, name = 'study.zip') => new File([bytes as BlobPart], name);
const text = async (blob: Blob) => new TextDecoder().decode(await blob.arrayBuffer());

describe('readZipEntries / extractZipEntry', () => {
  it('lists files (not folders) and extracts stored and deflated entries', async () => {
    const archive = zipFile(
      writeZip([
        { path: 'study/', method: 'store' },
        { path: 'study/a.dcm', data: 'stored body', method: 'store' },
        { path: 'study/b.dcm', data: 'deflated body '.repeat(50) },
        { path: 'Ünïcode/c.dcm', data: 'utf-8 name' },
      ]),
    );
    const entries = await readZipEntries(archive);
    expect(entries.map((e) => e.path)).toEqual(['study/a.dcm', 'study/b.dcm', 'Ünïcode/c.dcm']);
    expect(await text(await extractZipEntry(archive, entries[0]!))).toBe('stored body');
    expect(await text(await extractZipEntry(archive, entries[1]!))).toBe('deflated body '.repeat(50));
    expect(await text(await extractZipEntry(archive, entries[2]!))).toBe('utf-8 name');
  });

  it('reads ZIP64 archives and names without the UTF-8 flag', async () => {
    const archive = zipFile(writeZip([{ path: 'x.dcm', data: 'sixty-four', legacyName: true }], { zip64: true }));
    const [entry] = await readZipEntries(archive);
    expect(entry).toMatchObject({ path: 'x.dcm', uncompressedSize: 10 });
    expect(await text(await extractZipEntry(archive, entry!))).toBe('sixty-four');
  });

  it('rejects encrypted entries, unsupported methods and files that are not archives', async () => {
    const archive = zipFile(
      writeZip([
        { path: 'secret.dcm', data: 'x', method: 'store', encrypted: true },
        { path: 'bzip.dcm', data: 'x', method: 12 },
      ]),
    );
    const [secret, bzip] = await readZipEntries(archive);
    await expect(extractZipEntry(archive, secret!)).rejects.toThrow(/encrypted/);
    await expect(extractZipEntry(archive, bzip!)).rejects.toThrow(/BZIP2/);
    await expect(readZipEntries(new File(['not a zip at all, just text'], 'a.zip'))).rejects.toBeInstanceOf(ZipError);
    // Truncated: the directory at the end is missing.
    const whole = writeZip([{ path: 'a.dcm', data: 'abc' }]);
    await expect(readZipEntries(zipFile(whole.slice(0, whole.length - 30)))).rejects.toBeInstanceOf(ZipError);
  });

  it('recognises archives by extension or type', () => {
    expect(isZipFile(new File([], 'Study.ZIP'))).toBe(true);
    expect(isZipFile(new File([], 'download', { type: 'application/x-zip-compressed' }))).toBe(true);
    expect(isZipFile(new File([], 'IM0001'))).toBe(false);
  });
});

describe('expandArchives', () => {
  it('replaces archives by their files in place and skips macOS metadata', async () => {
    const before: IntakeFile = { file: new File(['a'], 'before.dcm'), relativePath: null };
    const after: IntakeFile = { file: new File(['b'], 'after.dcm'), relativePath: 'dir/after.dcm' };
    const archive: IntakeFile = {
      file: zipFile(
        writeZip([
          { path: 'CT/IM1', data: 'one' },
          { path: '__MACOSX/CT/._IM1', data: 'junk' },
          { path: 'CT/.DS_Store', data: 'junk' },
          { path: 'CT/IM2', data: 'two', method: 'store' },
        ]),
      ),
      relativePath: 'downloads/study.zip',
    };
    const progress = vi.fn();
    const result = await expandArchives([before, archive, after], { onProgress: progress });

    expect(result.files.map((f) => [f.file.name, f.relativePath])).toEqual([
      ['before.dcm', null],
      ['IM1', 'downloads/study.zip/CT/IM1'],
      ['IM2', 'downloads/study.zip/CT/IM2'],
      ['after.dcm', 'dir/after.dcm'],
    ]);
    expect(await text(result.files[2]!.file)).toBe('two');
    expect(result.ignoredCount).toBe(2);
    expect(result.issues).toEqual([]);
    expect(progress).toHaveBeenLastCalledWith(2, 2);
  });

  it('reports unreadable archives and entries that cannot be extracted', async () => {
    const result = await expandArchives([
      { file: new File(['nope'], 'broken.zip'), relativePath: null },
      { file: zipFile(writeZip([{ path: 'locked.dcm', data: 'x', method: 'store', encrypted: true }])), relativePath: null },
    ]);
    expect(result.files).toEqual([]);
    expect(result.issues.map((i) => [i.fileName, i.relativePath, i.code])).toEqual([
      ['broken.zip', null, 'archive-unreadable'],
      ['locked.dcm', 'study.zip/locked.dcm', 'archive-entry-unsupported'],
    ]);
  });
});

describe('runIntake with ZIP archives', () => {
  it('loads the DICOM files inside an archive and reports its problems', async () => {
    const dicom = (sopUID: string) => writeDicom(imageElements({ sopUID }));
    const archive = zipFile(
      writeZip([
        { path: 'series/1.dcm', data: dicom('7.1') },
        { path: 'series/2.dcm', data: dicom('7.2'), method: 'store' },
        { path: 'series/notes.txt', data: 'hello' },
        { path: 'series/locked.dcm', data: dicom('7.3'), encrypted: true, method: 'store' },
        { path: '__MACOSX/series/._1.dcm', data: 'junk' },
      ]),
    );
    const progress = vi.fn();
    let n = 0;
    const result = await runIntake([{ file: archive, relativePath: null }], {
      registerFile: () => `id-${++n}`,
      onProgress: progress,
    });

    expect(result.instances.map((i) => [i.id, i.fileName, i.relativePath])).toEqual([
      ['7.1', '1.dcm', 'study.zip/series/1.dcm'],
      ['7.2', '2.dcm', 'study.zip/series/2.dcm'],
    ]);
    expect(result.issues.map((i) => [i.fileName, i.code, i.severity])).toEqual([
      ['locked.dcm', 'archive-entry-unsupported', 'unsupported'],
      ['notes.txt', 'not-dicom', 'error'],
    ]);
    expect(result.ignoredCount).toBe(1);
    expect(progress).toHaveBeenCalledWith({ phase: 'extracting', processed: 3, total: 4 });
    expect(progress).toHaveBeenLastCalledWith({ phase: 'reading', processed: 3, total: 3 });
  });
});
