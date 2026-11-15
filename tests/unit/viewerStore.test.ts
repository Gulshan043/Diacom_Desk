import { beforeEach, describe, expect, it } from 'vitest';
import type { ViewState } from '@/lib/cornerstone/stackViewport';
import { selectSelectedSeries, useViewerStore } from '@/store/viewerStore';
import { makeInstance } from '../support/instances';

const view = (over: Partial<ViewState> = {}): ViewState => ({
  windowLevel: { windowWidth: 400, windowCenter: 40 },
  zoom: 1,
  inverted: false,
  ...over,
});

function loadSeries(count: number, seriesInstanceUID = 'S1') {
  const instances = Array.from({ length: count }, (_, i) =>
    makeInstance({
      sopInstanceUID: `${seriesInstanceUID}.${i}`,
      seriesInstanceUID,
      instanceNumber: i + 1,
      imagePositionPatient: [0, 0, i],
    }),
  );
  useViewerStore.getState().completeIntake({ instances, issues: [], ignoredCount: 0, aborted: false });
  // Imports land on the study list; open the study as the user would.
  if (!useViewerStore.getState().selectedSeriesUID) useViewerStore.getState().openStudy(STUDY);
  return instances;
}

/** Study Instance UID used by makeInstance by default. */
const STUDY = '2.25.100';

const state = () => useViewerStore.getState();

describe('viewer store: study list and opening studies', () => {
  beforeEach(() => state().resetDataset());

  it('lands on the study list after an import, with nothing selected', () => {
    state().completeIntake({
      instances: [makeInstance({ sopInstanceUID: 'a', seriesInstanceUID: 'S1' })],
      issues: [],
      ignoredCount: 0,
      aborted: false,
    });
    expect(state()).toMatchObject({ view: 'studies', selectedSeriesUID: null });
    expect(state().studies).toHaveLength(1);
  });

  it('opens a study at the first image of its first series', () => {
    loadSeries(3);
    expect(state()).toMatchObject({
      view: 'viewer',
      selectedSeriesUID: 'S1',
      currentImageIndex: 0,
      selectedInstanceId: 'S1.0',
    });
    expect(state().viewport.status).toBe('loading');
  });

  it('returns to the series already shown when reopening its study', () => {
    loadSeries(3, 'S1');
    loadSeries(3, 'S2');
    state().selectSeries('S2');
    state().setCurrentImageIndex(2);
    state().showStudyList();
    expect(state().view).toBe('studies');
    state().openStudy(STUDY);
    expect(state()).toMatchObject({ view: 'viewer', selectedSeriesUID: 'S2', currentImageIndex: 2 });
  });

  it('ignores unknown studies', () => {
    state().openStudy('nope');
    expect(state().view).toBe('studies');
  });

  it('switches to the viewer when an image is opened from the import report', () => {
    loadSeries(2);
    state().showStudyList();
    state().showInstance('S1.1');
    expect(state()).toMatchObject({ view: 'viewer', currentImageIndex: 1 });
  });

  it('removes one study and keeps the others', () => {
    loadSeries(3, 'S1');
    const other = makeInstance({ sopInstanceUID: 'B.1', studyInstanceUID: '2.25.200', seriesInstanceUID: 'B1' });
    state().completeIntake({ instances: [other], issues: [], ignoredCount: 0, aborted: false });
    expect(state().studies).toHaveLength(2);

    state().removeStudy('2.25.200');
    expect(state().studies.map((s) => s.studyInstanceUID)).toEqual([STUDY]);
    expect(state().instances['B.1']).toBeUndefined();
    expect(state().instanceOrder).toHaveLength(3);
    // The open study was not removed, so the viewer stays on it.
    expect(state().view).toBe('viewer');
    expect(state().selectedSeriesUID).toBe('S1');
  });

  it('returns to the study list when the open study is removed', () => {
    loadSeries(3, 'S1');
    state().removeStudy(STUDY);
    expect(state().studies).toEqual([]);
    expect(state().instanceOrder).toEqual([]);
    expect(state().view).toBe('studies');
    expect(state().selectedSeriesUID).toBeNull();
    expect(state().viewport).toEqual({ status: 'idle' });
  });

  it('ignores removing an unknown study', () => {
    loadSeries(2, 'S1');
    const before = state().studies;
    state().removeStudy('nope');
    expect(state().studies).toBe(before);
  });

  it('returns to an empty study list on Close all', () => {
    loadSeries(2);
    state().resetDataset();
    expect(state()).toMatchObject({ view: 'studies', studies: [], selectedSeriesUID: null });
  });
});

describe('viewer store: series and navigation', () => {
  beforeEach(() => state().resetDataset());

  it('ignores out-of-range image requests', () => {
    loadSeries(3);
    state().setCurrentImageIndex(2);
    expect(state().currentImageIndex).toBe(2);
    state().setCurrentImageIndex(3);
    state().setCurrentImageIndex(-1);
    expect(state().currentImageIndex).toBe(2);
  });

  it('follows the viewport when Cornerstone changes the image (wheel scrolling)', () => {
    loadSeries(5);
    state().setViewportDisplayed(0, view(), 'notice');
    state().syncDisplayedImage(3, view({ zoom: 2 }));
    expect(state()).toMatchObject({ currentImageIndex: 3, selectedInstanceId: 'S1.3' });
    expect(state().viewport).toEqual({ status: 'ready', view: view({ zoom: 2 }), notice: null });
  });

  it('ignores image syncs outside the series', () => {
    loadSeries(2);
    state().setViewportDisplayed(0, view(), null);
    state().syncDisplayedImage(9, view());
    expect(state().currentImageIndex).toBe(0);
  });

  it('updates the view only while an image is displayed', () => {
    loadSeries(2);
    state().updateView(view({ inverted: true }));
    expect(state().viewport.status).toBe('loading');
    state().setViewportDisplayed(0, view(), null);
    state().updateView(view({ inverted: true }));
    expect(state().viewport).toMatchObject({ status: 'ready', view: { inverted: true } });
  });

  it('starts a newly selected series at its first image', () => {
    loadSeries(4, 'S1');
    loadSeries(2, 'S2');
    state().setCurrentImageIndex(3);
    state().selectSeries('S2');
    expect(selectSelectedSeries(state())?.seriesInstanceUID).toBe('S2');
    expect(state().currentImageIndex).toBe(0);
    expect(state().viewport.status).toBe('loading');
  });

  it('shows a specific instance from another series', () => {
    loadSeries(3, 'S1');
    loadSeries(3, 'S2');
    state().showInstance('S2.2');
    expect(state()).toMatchObject({ selectedSeriesUID: 'S2', currentImageIndex: 2, selectedInstanceId: 'S2.2' });
  });

  it('remembers the active tool across datasets', () => {
    state().setActiveTool('Pan');
    state().resetDataset();
    expect(state().activeTool).toBe('Pan');
  });
});
