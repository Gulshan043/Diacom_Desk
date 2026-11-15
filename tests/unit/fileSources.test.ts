import { afterEach, describe, expect, it } from 'vitest';
import { FileUnavailableError, makeFileId, sourceIdOf } from '@/lib/sources/fileSource';
import { TemporarySessionSource } from '@/lib/sources/sessionSource';
import { fileSources } from '@/lib/sources/sourceRegistry';

const file = (name: string, text = 'DICM') => new File([text], name, { lastModified: 1_700_000_000_000 });

describe('file ids', () => {
  it('lead back to their source', () => {
    expect(makeFileId('session-3', 17)).toBe('session-3:17');
    expect(sourceIdOf('session-3:17')).toBe('session-3');
    expect(sourceIdOf('fs-directory-2:0')).toBe('fs-directory-2');
    expect(sourceIdOf('no-colon')).toBeNull();
  });
});

describe('TemporarySessionSource', () => {
  it('serves the files it was given, with their metadata', async () => {
    const source = new TemporarySessionSource('session-9', 'CT');
    const a = source.add(file('a.dcm', 'abc'), 'CT/a.dcm');
    const b = source.add(file('b.dcm'));
    expect([a, b]).toEqual(['session-9:0', 'session-9:1']);
    expect(await (await source.getFile(a)).text()).toBe('abc');
    expect(await source.getFileMetadata(a)).toEqual({
      name: 'a.dcm',
      size: 3,
      lastModified: 1_700_000_000_000,
      relativePath: 'CT/a.dcm',
    });
    expect((await source.getFileMetadata(b)).relativePath).toBeNull();
    expect(await source.verifyAccess()).toBe('granted');
    expect(source.size).toBe(2);
  });

  it('stops serving forgotten files and everything once disposed', async () => {
    const source = new TemporarySessionSource('session-9', 'CT');
    const a = source.add(file('a.dcm'));
    const b = source.add(file('b.dcm'));
    source.forget([a]);
    await expect(source.getFile(a)).rejects.toBeInstanceOf(FileUnavailableError);
    expect(source.size).toBe(1);

    source.dispose();
    await expect(source.getFile(b)).rejects.toMatchObject({ access: 'unavailable', fileId: b });
    expect(await source.verifyAccess()).toBe('unavailable');
    // A session file cannot be reopened after the session lets it go.
    expect(await source.reconnect()).toBe('unavailable');
    expect(() => source.add(file('c.dcm'))).toThrow(/disposed/);
  });
});

describe('fileSources', () => {
  afterEach(() => fileSources.clear());

  it('routes each file id to the source that owns it', async () => {
    const first = fileSources.createSessionSource('First');
    const second = fileSources.createSessionSource('Second');
    expect(first.id).not.toBe(second.id);
    const a = first.add(file('a.dcm', 'from first'));
    const b = second.add(file('b.dcm', 'from second'));
    expect(await (await fileSources.getFile(a)).text()).toBe('from first');
    expect(await (await fileSources.getFile(b)).text()).toBe('from second');
    expect((await fileSources.getFileMetadata(b)).name).toBe('b.dcm');
    expect(fileSources.get(first.id)).toBe(first);
  });

  it('reports files of unknown or disposed sources as unavailable', async () => {
    await expect(fileSources.getFile('session-404:0')).rejects.toBeInstanceOf(FileUnavailableError);
    await expect(fileSources.getFile('garbage')).rejects.toBeInstanceOf(FileUnavailableError);
    const source = fileSources.createSessionSource('Gone');
    const a = source.add(file('a.dcm'));
    fileSources.dispose(source.id);
    await expect(fileSources.getFile(a)).rejects.toBeInstanceOf(FileUnavailableError);
  });

  it('disposes a source once all of its files are forgotten (Remove study)', () => {
    const source = fileSources.createSessionSource('Two studies');
    const a = source.add(file('a.dcm'));
    const b = source.add(file('b.dcm'));
    fileSources.forget([a]);
    expect(fileSources.get(source.id)).toBe(source);
    fileSources.forget([b, 'unknown-source:1']);
    expect(fileSources.get(source.id)).toBeUndefined();
    expect(fileSources.size).toBe(0);
  });

  it('disposes every source on Close all', async () => {
    const a = fileSources.createSessionSource('A').add(file('a.dcm'));
    fileSources.createSessionSource('B').add(file('b.dcm'));
    fileSources.clear();
    expect(fileSources.size).toBe(0);
    await expect(fileSources.getFile(a)).rejects.toBeInstanceOf(FileUnavailableError);
  });
});
