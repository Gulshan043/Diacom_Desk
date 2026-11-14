import { parseSampleManifest } from '@/lib/studyList';
import { useViewerStore } from '@/store/viewerStore';
import type { SampleStudy } from '@/types/samples';
import { importFiles } from './intakeService';

const SAMPLES_BASE = '/samples/';

/**
 * Reads the list of sample studies the app ships with. A missing or broken
 * manifest just means no sample row; the app works without one.
 */
export async function loadSampleCatalog(): Promise<void> {
  try {
    const response = await fetch(`${SAMPLES_BASE}manifest.json`, { cache: 'no-cache' });
    if (!response.ok) return;
    useViewerStore.getState().setSampleCatalog(parseSampleManifest(await response.json()));
  } catch (error) {
    console.warn('[DICOM Desk] Sample catalog unavailable', error);
  }
}

/**
 * Opens a sample study: fetches its files from the app's own origin, runs
 * them through the normal import pipeline, then opens the study.
 */
export async function openSample(sample: SampleStudy): Promise<void> {
  const store = useViewerStore.getState();
  if (store.studies.some((s) => s.studyInstanceUID === sample.studyInstanceUID)) {
    store.openStudy(sample.studyInstanceUID);
    return;
  }

  try {
    const files = await Promise.all(
      sample.files.map(async (path) => {
        const response = await fetch(`${SAMPLES_BASE}${path}`);
        if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
        const name = path.split('/').pop() ?? path;
        return { file: new File([await response.blob()], name), relativePath: `samples/${path}` };
      }),
    );
    await importFiles(files);
  } catch (error) {
    console.error('[DICOM Desk] Could not load sample', error);
    useViewerStore.getState().setError({
      title: 'Sample unavailable',
      message: 'The sample study could not be loaded. Run "npm run samples" and reload the page.',
    });
    return;
  }

  useViewerStore.getState().openStudy(sample.studyInstanceUID);
}
