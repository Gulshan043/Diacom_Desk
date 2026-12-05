import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { clearLibrary, saveImport, setLibraryOwner } from '@/lib/library/libraryDb';
import { openLibraryFor } from '@/services/libraryService';
import { useViewerStore } from '@/store/viewerStore';
import { makeInstance } from '../support/instances';

const state = () => useViewerStore.getState();

afterEach(async () => {
  setLibraryOwner('user-a');
  await clearLibrary();
  await openLibraryFor(null);
});

describe('restoring the saved study list', () => {
  it('is loading from the page load until the signed-in user’s list is listed', async () => {
    // Until it is known who is signed in, the list is not "empty".
    expect(state().isRestoringLibrary).toBe(true);

    setLibraryOwner('user-a');
    const instance = makeInstance({ sopInstanceUID: '1.1', studyInstanceUID: 'ST1', seriesInstanceUID: 'SE1' });
    await saveImport({ id: 'src-1', kind: 'fs-access', name: 'CT', handles: [], importedAt: 1 }, [
      {
        ...instance,
        fileId: 'src-1:1.1',
        sourceId: 'src-1',
        studyInstanceUID: 'ST1',
        seriesInstanceUID: 'SE1',
        origin: { root: 0, path: ['CT', '1.1.dcm'], size: 1024, lastModified: 5 },
        savedAt: 1,
      },
    ]);

    const opening = openLibraryFor('user-a');
    expect(state().isRestoringLibrary).toBe(true);
    await opening;
    expect(state().isRestoringLibrary).toBe(false);
    expect(state().studies.map((study) => study.studyInstanceUID)).toEqual(['ST1']);
  });

  it('stops loading at once when nobody is signed in', async () => {
    await openLibraryFor(null);
    expect(state().isRestoringLibrary).toBe(false);
  });
});
