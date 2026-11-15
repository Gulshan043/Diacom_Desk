import { describe, expect, it } from 'vitest';
import { listZipEntries } from '../support/zipEntries';
import { FileUnavailableError } from '@/lib/sources/fileSource';
import { FileSystemAccessSource, RestoredSessionSource } from '@/lib/sources/fileSystemAccessSource';
import { filesFromHandles } from '@/lib/sources/fsAccess';
import type { FileOrigin } from '@/types/intake';
import { writeDicom } from '../support/dicomWriter';
import { imageElements } from '../support/fixtures';
import { FakeDirectoryHandle, FakeFileHandle, asHandle } from '../support/fsHandles';
import { writeZip } from '../support/zipWriter';

const dicom = (sopUID: string) => writeDicom(imageElements({ sopUID }));

/** A picked folder "Study" with CT/1.dcm and CT/2.dcm. */
function pickedFolder() {
  const root = new FakeDirectoryHandle('Study');
  const one = root.addFile('CT/1.dcm', dicom('7.1'), 1000);
  root.addFile('CT/2.dcm', dicom('7.2'), 1000);
  root.addFile('CT/.DS_Store', 'junk');
  return { root, one };
}

async function importFrom(source: FileSystemAccessSource, roots: FileSystemHandle[]) {
  const files = await filesFromHandles(roots);
  const uids = ['7.1', '7.2', '7.3'];
  return files.map((f, i) => source.add(f.origin as FileOrigin, f.file.name, uids[i]));
}

describe('filesFromHandles', () => {
  it('walks picked folders in name order, keeping paths and origins, without system files', async () => {
    const { root } = pickedFolder();
    const single = new FakeFileHandle('loose.dcm', 'x', 5);
    const files = await filesFromHandles([asHandle(root), asHandle(single)]);
    expect(files.map((f) => [f.file.name, f.relativePath, f.origin])).toEqual([
      ['1.dcm', 'Study/CT/1.dcm', { root: 0, path: ['CT', '1.dcm'], size: files[0]!.file.size, lastModified: 1000 }],
      ['2.dcm', 'Study/CT/2.dcm', { root: 0, path: ['CT', '2.dcm'], size: files[1]!.file.size, lastModified: 1000 }],
      ['loose.dcm', null, { root: 1, path: [], size: 1, lastModified: 5 }],
    ]);
  });
});

describe('FileSystemAccessSource', () => {
  it('reads files again through the picked folder, in place', async () => {
    const { root } = pickedFolder();
    const source = new FileSystemAccessSource('fs-1', 'Study', [asHandle(root)]);
    const [first] = await importFrom(source, [asHandle(root)]);
    const file = await source.getFile(first!);
    expect(file.name).toBe('1.dcm');
    expect(await source.getFileMetadata(first!)).toMatchObject({ name: '1.dcm', relativePath: 'Study/CT/1.dcm' });
    expect(await source.verifyAccess()).toBe('granted');
  });

  it('asks for permission again, and reads once it is granted (Reconnect)', async () => {
    const { root } = pickedFolder();
    const source = new FileSystemAccessSource('fs-1', 'Study', [asHandle(root)]);
    const [first] = await importFrom(source, [asHandle(root)]);
    root.permission.value = 'prompt';
    await expect(source.getFile(first!)).rejects.toMatchObject({ access: 'prompt' });
    expect(await source.verifyAccess()).toBe('prompt');
    expect(await source.reconnect()).toBe('granted');
    expect((await source.getFile(first!)).name).toBe('1.dcm');
  });

  it('reports a moved folder as unavailable, and reads from the new place after Relink', async () => {
    const { root } = pickedFolder();
    const source = new FileSystemAccessSource('fs-1', 'Study', [asHandle(root)]);
    const [first] = await importFrom(source, [asHandle(root)]);
    root.children.delete('CT');
    const error = await source.getFile(first!).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(FileUnavailableError);
    expect(error).toMatchObject({ access: 'unavailable', message: expect.stringContaining('Relink') });

    const moved = pickedFolder().root;
    source.relink(new Map([[0, asHandle(moved)]]));
    expect((await source.getFile(first!)).name).toBe('1.dcm');
  });

  it('refuses a file that changed, but accepts a copy with a new date that is still the same image', async () => {
    const { root, one } = pickedFolder();
    const source = new FileSystemAccessSource('fs-1', 'Study', [asHandle(root)]);
    const [first] = await importFrom(source, [asHandle(root)]);

    one.lastModified = 2000; // copied: new date, same contents
    expect((await source.getFile(first!)).name).toBe('1.dcm');

    one.contents = dicom('9.9'); // another image (same size), new date
    one.lastModified = 3000;
    await expect(source.getFile(first!)).rejects.toThrow(/has changed since it was imported/);

    one.contents = 'short';
    await expect(source.getFile(first!)).rejects.toThrow(/has changed/);
  });

  it('extracts ZIP entries one at a time from the picked archive', async () => {
    const zip = writeZip([
      { path: 'MR/a.dcm', data: dicom('8.1') },
      { path: 'MR/b.dcm', data: dicom('8.2'), method: 'store' },
    ]);
    const archive = new FakeFileHandle('mr.zip', zip, 4000);
    const source = new FileSystemAccessSource('fs-z', 'mr.zip', [asHandle(archive)]);
    const entries = await listZipEntries(zip);
    const ids = entries.map((entry, i) =>
      source.add({ root: 0, path: [], size: zip.length, lastModified: 4000, entry }, entry.path.split('/').at(-1)!, `8.${i + 1}`),
    );
    const b = await source.getFile(ids[1]!);
    expect(b.name).toBe('b.dcm');
    expect(new Uint8Array(await b.arrayBuffer())).toEqual(dicom('8.2'));
    expect(await source.getFileMetadata(ids[0]!)).toMatchObject({ relativePath: 'mr.zip/MR/a.dcm' });
  });

  it('keeps its ids unique after a restore', async () => {
    const { root } = pickedFolder();
    const source = new FileSystemAccessSource('fs-1', 'Study', [asHandle(root)]);
    source.restore('fs-1:7', { root: 0, path: ['CT', '1.dcm'], size: 1, lastModified: 1 }, '1.dcm', '7.1');
    expect(source.add({ root: 0, path: ['CT', '2.dcm'], size: 1, lastModified: 1 }, '2.dcm')).toBe('fs-1:8');
  });
});

describe('RestoredSessionSource', () => {
  it('lists its files but cannot read them, and says how to relink', async () => {
    const source = new RestoredSessionSource('session-x', 'CT files');
    source.restore('session-x:0');
    expect(source.size).toBe(1);
    await expect(source.getFile('session-x:0')).rejects.toThrow(/Choose the same files again/);
    expect(await source.verifyAccess()).toBe('unavailable');
  });
});
