import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ViewState } from '@/lib/cornerstone/stackViewport';
import { NO_TRANSFORM } from '@/lib/viewTransform';
import {
  selectMprUnavailableReason,
  selectPaneKeyImageCount,
  selectSelectedSeries,
  useViewerStore,
} from '@/store/viewerStore';
import { makeInstance } from '../support/instances';

const view = (over: Partial<ViewState> = {}): ViewState => ({
  windowLevel: { windowWidth: 400, windowCenter: 40 },
  zoom: 1,
  inverted: false,
  transform: NO_TRANSFORM,
  screenOrientation: null,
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

  it('keeps key images per study, in order, until deleted or the study goes', () => {
    loadSeries(2);
    const image = (id: string) => ({ id, kind: 'full' as const, src: 'data:,', width: 4, height: 3, caption: `Key image ${id}`, instanceId: 'S1.0' });
    state().addKeyImage(STUDY, image('a'));
    state().addKeyImage(STUDY, image('b'));
    // Not for a study that is not loaded.
    state().addKeyImage('nope', image('c'));
    expect(state().keyImages[STUDY]?.map((k) => k.id)).toEqual(['a', 'b']);
    expect(state().keyImages.nope).toBeUndefined();

    state().removeKeyImage(STUDY, 'a');
    expect(state().keyImages[STUDY]?.map((k) => k.id)).toEqual(['b']);
    const before = state().keyImages;
    state().removeKeyImage(STUDY, 'unknown');
    expect(state().keyImages).toBe(before);

    state().removeStudy(STUDY);
    expect(state().keyImages[STUDY]).toBeUndefined();
    state().addKeyImage(STUDY, image('d'));
    expect(state().keyImages).toEqual({});
  });

  it("updates or removes an image's key images, and counts them for its pane", () => {
    loadSeries(2);
    const image = (id: string, instanceId: string | null) => ({ id, kind: 'full' as const, src: 'data:,', width: 4, height: 3, caption: id, instanceId });
    state().addKeyImage(STUDY, image('a', 'S1.0'));
    state().addKeyImage(STUDY, image('b', 'S1.1'));
    state().addKeyImage(STUDY, image('c', 'S1.0'));
    const ids = () => state().keyImages[STUDY]?.map((k) => k.id);
    // The pane shows S1.0, captured twice.
    expect(selectPaneKeyImageCount(state(), 0)).toBe(2);

    // Update: in the first one's place; the other of the same image goes.
    state().replaceKeyImage(STUDY, image('a2', 'S1.0'));
    expect(ids()).toEqual(['a2', 'b']);
    expect(selectPaneKeyImageCount(state(), 0)).toBe(1);
    // An image without key images, or of no known image: added.
    state().replaceKeyImage(STUDY, image('d', null));
    expect(ids()).toEqual(['a2', 'b', 'd']);

    state().removeKeyImagesOf(STUDY, 'S1.0');
    expect(ids()).toEqual(['b', 'd']);
    expect(selectPaneKeyImageCount(state(), 0)).toBe(0);
    const before = state().keyImages;
    state().removeKeyImagesOf(STUDY, 'S1.0');
    expect(state().keyImages).toBe(before);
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

describe('viewer store: layouts and panes', () => {
  const single = { rows: 1, cols: 1 };

  /** A study with series S1, S2 and S3 of two images each. */
  function loadStudy() {
    const instances = ['S1', 'S2', 'S3'].flatMap((series, s) =>
      [0, 1].map((i) =>
        makeInstance({
          sopInstanceUID: `${series}.${i}`,
          seriesInstanceUID: series,
          seriesNumber: s + 1,
          instanceNumber: i + 1,
          imagePositionPatient: [0, 0, i],
        }),
      ),
    );
    state().completeIntake({ instances, issues: [], ignoredCount: 0, aborted: false });
  }

  beforeEach(() => {
    state().resetDataset();
    state().setLayout(single);
  });
  afterEach(() => state().setLayout(single));

  it('spreads an opened study over the panes', () => {
    state().setLayout({ rows: 1, cols: 2 });
    loadStudy();
    state().openStudy(STUDY);
    expect(state().panes.map((p) => p.seriesUID)).toEqual(['S1', 'S2']);
    expect(state().activePane).toBe(0);
    expect(state().selectedSeriesUID).toBe('S1');
  });

  it('fills new panes with unseen series and keeps the shown ones', () => {
    loadStudy();
    state().openStudy(STUDY);
    state().selectSeries('S2');
    state().setLayout({ rows: 1, cols: 3 });
    expect(state().panes.map((p) => p.seriesUID)).toEqual(['S2', 'S1', 'S3']);
    expect(state().panes[1]?.viewport).toEqual({ status: 'loading' });

    state().setActivePane(2);
    state().setLayout({ rows: 1, cols: 2 });
    expect(state().panes.map((p) => p.seriesUID)).toEqual(['S2', 'S1']);
    // The active pane was removed: the first pane takes over.
    expect(state().activePane).toBe(0);
  });

  it('keeps a pane untouched when the layout grows', () => {
    loadStudy();
    state().openStudy(STUDY);
    state().setViewportDisplayed(1, view(), null);
    const before = state().panes[0];
    state().setLayout({ rows: 2, cols: 2 });
    expect(state().panes[0]).toBe(before);
    expect(state().panes.map((p) => p.seriesUID)).toEqual(['S1', 'S2', 'S3', null]);
  });

  it('projects the active pane onto the selected-image fields', () => {
    state().setLayout({ rows: 1, cols: 2 });
    loadStudy();
    state().openStudy(STUDY);
    state().setViewportDisplayed(1, view({ zoom: 2 }), null, 1);
    expect(state().currentImageIndex).toBe(0);

    state().setActivePane(1);
    expect(state()).toMatchObject({ selectedSeriesUID: 'S2', currentImageIndex: 1, selectedInstanceId: 'S2.1' });
    expect(selectSelectedSeries(state())?.seriesInstanceUID).toBe('S2');
    // Commands without a pane act on the active one.
    state().setCurrentImageIndex(0);
    expect(state().panes[1]?.imageIndex).toBe(0);
    expect(state().panes[0]?.imageIndex).toBe(0);
  });

  it('shows a dropped series in the target pane and activates it', () => {
    state().setLayout({ rows: 1, cols: 2 });
    loadStudy();
    state().openStudy(STUDY);
    state().selectSeries('S3', 1);
    expect(state().panes.map((p) => p.seriesUID)).toEqual(['S1', 'S3']);
    expect(state().activePane).toBe(1);
  });

  it('shows an instance in the pane already showing its series', () => {
    state().setLayout({ rows: 1, cols: 2 });
    loadStudy();
    state().openStudy(STUDY);
    state().showInstance('S2.1');
    expect(state().activePane).toBe(1);
    expect(state().panes[1]).toMatchObject({ seriesUID: 'S2', imageIndex: 1, instanceId: 'S2.1' });
  });

  it('empties the panes of a removed study but keeps the layout', () => {
    state().setLayout({ rows: 1, cols: 2 });
    loadStudy();
    state().openStudy(STUDY);
    state().removeStudy(STUDY);
    expect(state().layout).toEqual({ rows: 1, cols: 2 });
    expect(state().panes.every((p) => p.seriesUID === null)).toBe(true);
    expect(state().view).toBe('studies');
  });
});

describe('viewer store: MPR', () => {
  beforeEach(() => {
    state().resetDataset();
    state().setLayout({ rows: 1, cols: 1 });
  });

  const plane = (sliceIndex: number) => ({ sliceIndex, sliceCount: 48, view: view(), orientation: null });

  it('opens MPR for the active series only when it can be reconstructed', () => {
    loadSeries(1, 'SCOUT');
    state().openMpr();
    expect(state().mpr).toBeNull();

    loadSeries(10, 'S1');
    state().selectSeries('S1');
    state().openMpr();
    expect(state().mpr).toEqual({
      seriesUID: 'S1',
      load: { status: 'loading', loaded: 0, total: 10 },
      activePlane: 0,
      planes: [null, null, null],
    });
  });

  it('records loading, planes and the active plane, and ignores planes out of range', () => {
    loadSeries(10, 'S1');
    state().openMpr('S1');
    state().setMprLoad({ status: 'ready' });
    state().setMprPlane(1, plane(5));
    state().setMprPlane(3, plane(9));
    state().setActiveMprPlane(2);
    state().setActiveMprPlane(7);
    expect(state().mpr).toMatchObject({ load: { status: 'ready' }, activePlane: 2, planes: [null, plane(5), null] });
  });

  it('switches MPR to another series that can be reconstructed, and closes it for one that cannot', () => {
    loadSeries(1, 'SCOUT');
    loadSeries(10, 'S1');
    loadSeries(12, 'S2');
    state().selectSeries('S1');
    state().openMpr();
    state().selectSeries('S2');
    expect(state().mpr).toMatchObject({ seriesUID: 'S2', load: { status: 'loading', total: 12 } });
    // The pane behind MPR follows, so closing MPR shows the series last chosen.
    expect(state().selectedSeriesUID).toBe('S2');

    state().selectSeries('SCOUT');
    expect(state().mpr).toBeNull();
    expect(state().selectedSeriesUID).toBe('SCOUT');
  });

  it('closes MPR when leaving the viewer, changing the layout or removing its study', () => {
    loadSeries(10, 'S1');
    const reopen = () => {
      state().openStudy(STUDY);
      state().openMpr('S1');
      expect(state().mpr).not.toBeNull();
    };
    reopen();
    state().showStudyList();
    expect(state().mpr).toBeNull();

    reopen();
    state().setLayout({ rows: 1, cols: 2 });
    expect(state().mpr).toBeNull();

    reopen();
    state().removeStudy(STUDY);
    expect(state().mpr).toBeNull();
  });

  it('explains why a series cannot be reconstructed', () => {
    loadSeries(3, 'S1');
    expect(selectMprUnavailableReason(state(), 'S1')).toBe('MPR needs at least 5 slices; this series has 3.');
    expect(selectMprUnavailableReason(state(), null)).toBe('Select a series to reconstruct.');
  });
});
