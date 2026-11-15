'use client';

import { useCallback, useEffect, useState } from 'react';
import { imageIdForFile } from '@/lib/cornerstone/imageIds';
import { StackViewportController } from '@/lib/cornerstone/stackViewport';
import { ViewportTools } from '@/lib/cornerstone/viewportTools';
import { plural } from '@/lib/path';
import { attachViewer } from '@/services/viewerService';
import { selectSelectedSeries, useViewerStore } from '@/store/viewerStore';
import { ProbeLoupe } from './ProbeLoupe';
import { SliceScrollbar } from './SliceScrollbar';
import { ViewportOverlay } from './ViewportOverlay';
import { ViewportStatus } from './ViewportStatus';

const DECODE_ERROR =
  'This image could not be displayed. The file may be damaged, or its pixel data uses an encoding the browser decoder cannot read.';

function skippedNotice(skipped: number): string | null {
  return skipped > 0 ? `${plural(skipped, 'image')} could not be decoded and ${skipped === 1 ? 'was' : 'were'} skipped.` : null;
}

/**
 * The main stack viewport. Loaded with next/dynamic (ssr: false): it is only
 * ever rendered in the browser after Cornerstone has been initialised.
 */
export default function StackViewer() {
  const [controller, setController] = useState<StackViewportController | null>(null);
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const series = useViewerStore(selectSelectedSeries);
  const currentImageIndex = useViewerStore((s) => s.currentImageIndex);
  const showLoupe = useViewerStore((s) => s.activeTool === 'Probe' && s.viewport.status === 'ready');
  const erasing = useViewerStore((s) => s.activeTool === 'Eraser');

  // Changes when the series or its set of images changes, not on every regroup.
  const stackKey = series ? `${series.seriesInstanceUID}|${series.instanceIds.length}` : null;

  // One rendering engine and tool group per mounted element, destroyed with it.
  const attachElement = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    const instance = StackViewportController.create(element);
    const tools = ViewportTools.create(instance.renderingEngineId, instance.viewportId);
    const detach = attachViewer(instance, tools);
    setController(instance);
    setElement(element);

    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => instance.resize());
    });
    observer.observe(element);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      detach();
      tools.destroy();
      instance.destroy();
      setController(null);
      setElement(null);
    };
  }, []);

  // A new series: set the stack, starting at the requested image.
  useEffect(() => {
    if (!controller || !stackKey) return;
    const state = useViewerStore.getState();
    const current = selectSelectedSeries(state);
    if (!current) return;

    let imageIds: string[];
    try {
      imageIds = current.instanceIds.map((id) => imageIdForFile(state.instances[id]?.fileId ?? ''));
    } catch (error) {
      console.error('[DICOM Desk] Could not prepare image ids', error);
      state.setViewportError('The files for this series are no longer available. Please load them again.');
      return;
    }

    state.setViewportLoading();
    controller.showStack(stackKey, imageIds, state.currentImageIndex).then(
      (result) => {
        if (!result) return;
        useViewerStore
          .getState()
          .setViewportDisplayed(result.index, controller.getViewState(), skippedNotice(result.skipped));
      },
      (error: unknown) => {
        console.error('[DICOM Desk] Could not display series', error);
        useViewerStore.getState().setViewportError(DECODE_ERROR);
      },
    );
  }, [controller, stackKey]);

  // Another image of the same series was requested (buttons, keys, report).
  // Wheel scrolling moves the viewport directly; the store then already
  // matches it and nothing happens here.
  useEffect(() => {
    if (!controller || controller.stackKey !== stackKey) return;
    if (controller.currentIndex === currentImageIndex) return;
    controller.showIndex(currentImageIndex).then(
      (result) => {
        if (!result) return;
        useViewerStore
          .getState()
          .setViewportDisplayed(result.index, controller.getViewState(), skippedNotice(result.skipped));
      },
      (error: unknown) => {
        console.error('[DICOM Desk] Could not display image', error);
        useViewerStore.getState().setViewportError(DECODE_ERROR);
      },
    );
  }, [controller, stackKey, currentImageIndex]);

  return (
    <div className="flex min-h-0 flex-1 bg-sunken p-1 max-sm:p-0">
      {/* The accent frame marks the active viewport. */}
      <div className="flex min-w-0 flex-1 overflow-hidden rounded-sm border border-accent/55 bg-black max-sm:rounded-none">
        <div className="relative min-w-0 flex-1 overflow-hidden">
          {/* Cornerstone owns this element's children; React renders nothing inside it. */}
          <div
            ref={attachElement}
            className="absolute inset-0"
            data-testid="stack-viewport"
            // Erase shows its own cursor (globals.css) instead of Cornerstone's small tool icon.
            data-eraser={erasing || undefined}
            onContextMenu={(event) => event.preventDefault()}
            // Middle-drag pans; stop the browser's autoscroll from taking it.
            onMouseDown={(event) => {
              if (event.button === 1) event.preventDefault();
            }}
          />
          <ViewportOverlay />
          {showLoupe && element && <ProbeLoupe element={element} />}
          <ViewportStatus />
        </div>
        <SliceScrollbar />
      </div>
    </div>
  );
}
