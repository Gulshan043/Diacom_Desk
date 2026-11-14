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
  return instances;
}

const state = () => useViewerStore.getState();

describe('viewer store: series and navigation', () => {
  beforeEach(() => state().resetDataset());

  it('opens the first series after the first import', () => {
    loadSeries(3);
    expect(state().selectedSeriesUID).toBe('S1');
    expect(state().currentImageIndex).toBe(0);
    expect(state().selectedInstanceId).toBe('S1.0');
    expect(state().viewport.status).toBe('loading');
  });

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
