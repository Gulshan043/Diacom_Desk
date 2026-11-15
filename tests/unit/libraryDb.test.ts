import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import {
  clearLibrary,
  closeLibrary,
  deleteInstances,
  loadLibrary,
  saveImport,
  saveSource,
  type InstanceRecord,
  type SourceRecord,
} from '@/lib/library/libraryDb';
import { makeInstance } from '../support/instances';

function sourceRecord(id: string, over: Partial<SourceRecord> = {}): SourceRecord {
  return { id, kind: 'fs-access', name: id, handles: [], importedAt: 1, ...over };
}

function instanceRecord(sop: string, sourceId: string, study = 'ST1', series = 'SE1'): InstanceRecord {
  const instance = makeInstance({ sopInstanceUID: sop, studyInstanceUID: study, seriesInstanceUID: series });
  return {
    ...instance,
    fileId: `${sourceId}:${sop}`,
    sourceId,
    studyInstanceUID: study,
    seriesInstanceUID: series,
    origin: { root: 0, path: ['CT', `${sop}.dcm`], size: 1024, lastModified: 5 },
    savedAt: 1,
  };
}

afterEach(async () => {
  await clearLibrary();
  await closeLibrary();
});

describe('library (IndexedDB)', () => {
  it('saves an import and loads it back, metadata and origins included', async () => {
    await saveImport(sourceRecord('fs-a'), [instanceRecord('1.1', 'fs-a'), instanceRecord('1.2', 'fs-a', 'ST1', 'SE2')]);
    const { sources, instances } = await loadLibrary();
    expect(sources.map((s) => s.id)).toEqual(['fs-a']);
    expect(instances.map((i) => [i.id, i.seriesInstanceUID, i.fileId])).toEqual([
      ['1.1', 'SE1', 'fs-a:1.1'],
      ['1.2', 'SE2', 'fs-a:1.2'],
    ]);
    expect(instances[0]?.origin).toEqual({ root: 0, path: ['CT', '1.1.dcm'], size: 1024, lastModified: 5 });
    expect(instances[0]?.metadata.patientName).toBe('Doe^Jane');
  });

  it('survives closing and reopening the database (a reload)', async () => {
    await saveImport(sourceRecord('fs-a'), [instanceRecord('1.1', 'fs-a')]);
    await closeLibrary();
    expect((await loadLibrary()).instances).toHaveLength(1);
  });

  it('replaces an instance imported again and drops the source it leaves empty (relink)', async () => {
    await saveImport(sourceRecord('session-old', { kind: 'session' }), [instanceRecord('1.1', 'session-old')]);
    await saveImport(sourceRecord('session-new', { kind: 'session' }), [instanceRecord('1.1', 'session-new')]);
    const { sources, instances } = await loadLibrary();
    expect(instances.map((i) => i.sourceId)).toEqual(['session-new']);
    expect(sources.map((s) => s.id)).toEqual(['session-new']);
  });

  it('removes instances and the sources they empty, keeping the rest', async () => {
    await saveImport(sourceRecord('fs-a'), [instanceRecord('1.1', 'fs-a', 'ST1'), instanceRecord('2.1', 'fs-a', 'ST2')]);
    await saveImport(sourceRecord('fs-b'), [instanceRecord('3.1', 'fs-b', 'ST3')]);
    await deleteInstances(['3.1', 'unknown']);
    let library = await loadLibrary();
    expect(library.sources.map((s) => s.id)).toEqual(['fs-a']);
    await deleteInstances(['1.1']);
    library = await loadLibrary();
    expect(library.instances.map((i) => i.id)).toEqual(['2.1']);
    expect(library.sources.map((s) => s.id)).toEqual(['fs-a']);
  });

  it('updates a source after relink and empties everything on clear', async () => {
    await saveImport(sourceRecord('fs-a', { name: 'Old name' }), [instanceRecord('1.1', 'fs-a')]);
    await saveSource(sourceRecord('fs-a', { name: 'New name' }));
    expect((await loadLibrary()).sources[0]?.name).toBe('New name');
    await clearLibrary();
    expect(await loadLibrary()).toEqual({ sources: [], instances: [] });
  });
});
