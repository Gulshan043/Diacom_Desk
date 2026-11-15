import { describe, expect, it, vi } from 'vitest';
import { isSystemFile } from '@/lib/intake/collectFiles';
import { runIntake } from '@/lib/intake/runIntake';
import type { IntakeFile } from '@/types/intake';
import { toFile, writeDicom } from '../support/dicomWriter';
import { imageElements, type ImageFixture } from '../support/fixtures';

function dicom(name: string, fixture: ImageFixture = {}, relativePath: string | null = null): IntakeFile {
  return { file: toFile(writeDicom(imageElements(fixture)), name), relativePath };
}

function text(name: string): IntakeFile {
  return { file: new File(['not dicom'], name), relativePath: null };
}

function registry() {
  let n = 0;
  return vi.fn<(file: File, relativePath: string | null) => string>((file) => `id-${++n}-${file.name}`);
}

describe('runIntake', () => {
  it('returns instances in input order and an issue for each rejected file', async () => {
    const registerFile = registry();
    const result = await runIntake(
      [
        dicom('a.dcm', { sopUID: '1.1' }),
        text('readme.txt'),
        dicom('b.dcm', { sopUID: '1.2' }, 'study/b.dcm'),
        dicom('c.dcm', { sopUID: '1.3', omit: [0x0020000e] }),
      ],
      { registerFile, concurrency: 3 },
    );

    expect(result.aborted).toBe(false);
    expect(result.instances.map((i) => i.id)).toEqual(['1.1', '1.2']);
    expect(result.instances[1]).toMatchObject({
      fileName: 'b.dcm',
      relativePath: 'study/b.dcm',
      fileId: 'id-2-b.dcm',
    });
    expect(result.issues.map((i) => [i.fileName, i.code, i.severity])).toEqual([
      ['readme.txt', 'not-dicom', 'error'],
      ['c.dcm', 'missing-identifiers', 'error'],
    ]);
    // Only accepted files are registered.
    expect(registerFile).toHaveBeenCalledTimes(2);
    // Sources get each accepted file with its folder-relative path.
    expect(registerFile.mock.calls.map(([f, path]) => [f.name, path])).toEqual([
      ['a.dcm', null],
      ['b.dcm', 'study/b.dcm'],
    ]);
  });

  it('keeps the first copy of duplicated instances, regardless of read order', async () => {
    // Make the first file finish last, so completion order differs from input order.
    const files = [dicom('first.dcm', { sopUID: '9.9' }), dicom('second.dcm', { sopUID: '9.9' })];
    const { parseDicomFile } = await import('@/lib/dicom/parseDicomFile');
    const parse = vi.fn(async (file: File) => {
      if (file.name === 'first.dcm') await new Promise((r) => setTimeout(r, 20));
      return parseDicomFile(file);
    });

    const result = await runIntake(files, { registerFile: registry(), concurrency: 2, parse });
    expect(result.instances.map((i) => i.fileName)).toEqual(['first.dcm']);
    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]).toMatchObject({ fileName: 'second.dcm', code: 'duplicate', severity: 'skipped' });
    expect(result.issues[0]?.message).toContain('first.dcm');
  });

  it('treats instances already in the dataset as duplicates', async () => {
    const result = await runIntake([dicom('again.dcm', { sopUID: '5.5' })], {
      registerFile: registry(),
      knownInstanceIds: new Set(['5.5']),
    });
    expect(result.instances).toHaveLength(0);
    expect(result.issues[0]).toMatchObject({ code: 'duplicate', message: 'Duplicate: this image is already loaded.' });
  });

  it('silently ignores operating-system files', async () => {
    const result = await runIntake([text('.DS_Store'), text('Thumbs.db'), dicom('a.dcm')], {
      registerFile: registry(),
    });
    expect(result.ignoredCount).toBe(2);
    expect(result.issues).toHaveLength(0);
    expect(result.instances).toHaveLength(1);
  });

  it('reports progress up to the total', async () => {
    const onProgress = vi.fn();
    await runIntake([dicom('a.dcm', { sopUID: '1' }), dicom('b.dcm', { sopUID: '2' }), text('x.txt')], {
      registerFile: registry(),
      onProgress,
    });
    expect(onProgress).toHaveBeenNthCalledWith(1, { phase: 'reading', processed: 0, total: 3 });
    expect(onProgress).toHaveBeenLastCalledWith({ phase: 'reading', processed: 3, total: 3 });
  });

  it('turns unexpected parser exceptions into issues', async () => {
    const parse = vi.fn().mockRejectedValue('boom');
    const result = await runIntake([dicom('a.dcm')], { registerFile: registry(), parse });
    expect(result.issues[0]).toMatchObject({ code: 'corrupted', detail: 'boom' });
  });

  it('returns nothing and registers nothing when aborted', async () => {
    const controller = new AbortController();
    const registerFile = registry();
    const files = Array.from({ length: 20 }, (_, i) => dicom(`f${i}.dcm`, { sopUID: `2.${i}` }));
    const onProgress = vi.fn(({ processed }: { processed: number }) => {
      if (processed === 3) controller.abort();
    });

    const result = await runIntake(files, { registerFile, signal: controller.signal, onProgress, concurrency: 1 });
    expect(result).toMatchObject({ aborted: true, instances: [], issues: [] });
    expect(registerFile).not.toHaveBeenCalled();
    expect(onProgress).toHaveBeenLastCalledWith({ phase: 'reading', processed: 3, total: 20 });
  });
});

describe('isSystemFile', () => {
  it.each(['.DS_Store', 'Thumbs.db', 'desktop.ini', '._IM0001'])('ignores %s', (name) => {
    expect(isSystemFile(name)).toBe(true);
  });

  it.each(['IM0001', 'image.dcm', 'DICOMDIR', '1.2.840.113619.2.55.dcm'])('keeps %s', (name) => {
    expect(isSystemFile(name)).toBe(false);
  });
});
