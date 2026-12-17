'use client';

import { useCallback, useEffect, useState, type DragEvent } from 'react';
import { resolveImageIds } from '@/lib/cornerstone/imageIds';
import { StackViewportController, type ViewerEngine } from '@/lib/cornerstone/stackViewport';
import type { ViewportTools } from '@/lib/cornerstone/viewportTools';
import { cn } from '@/lib/cn';
import { SERIES_DRAG_TYPE, paneColor } from '@/lib/layout';
import { plural } from '@/lib/path';
import { FileUnavailableError, logLoadError } from '@/lib/sources/fileSource';
import { sourceActionFor } from '@/services/libraryService';
import { removePaneKeyImages, saveKeyImage } from '@/services/reportService';
import { attachPane } from '@/services/viewerService';
import { selectPaneKeyImageCount, selectPaneSeries, useViewerStore } from '@/store/viewerStore';
import { KeyImageMenu, KeyImagePicker, type KeyImageMode, type KeyImagePick } from './KeyImageMenu';
import { Toast } from '@/components/app/Toast';
import { ProbeLoupe } from './ProbeLoupe';
import { SliceScrollbar } from './SliceScrollbar';
import { TouchLoupe } from './TouchLoupe';
import { ViewportOverlay } from './ViewportOverlay';
import { ViewportStatus } from './ViewportStatus';

const DECODE_ERROR =
  'This image could not be displayed. The file may be damaged, or its pixel data uses an encoding the browser decoder cannot read.';

function skippedNotice(skipped: number): string | null {
  return skipped > 0 ? `${plural(skipped, 'image')} could not be decoded and ${skipped === 1 ? 'was' : 'were'} skipped.` : null;
}

interface PaneProps {
  index: number;
  viewer: ViewerEngine;
  tools: ViewportTools;
  showLoupe: boolean;
}

/**
 * The Cornerstone viewport of a pane that has a series. Mounted only while
 * the pane shows one, so an emptied pane releases its viewport.
 */
function PaneViewport({ index, viewer, tools, showLoupe }: PaneProps) {
  const [controller, setController] = useState<StackViewportController | null>(null);
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const series = useViewerStore((s) => selectPaneSeries(s, index));
  const imageIndex = useViewerStore((s) => s.panes[index]?.imageIndex ?? 0);
  const isReady = useViewerStore((s) => s.panes[index]?.viewport.status === 'ready');
  const erasing = useViewerStore((s) => s.activeTool === 'Eraser');
  /** Magnify shows its own lens under the finger; the touch loupe gives way to it. */
  const magnifying = useViewerStore((s) => s.activeTool === 'Magnify');
  /** A part of the image is being chosen for a key image (Selection or Freeform), to add or to update this image's. */
  const [picking, setPicking] = useState<{ mode: KeyImagePick; replace: boolean } | null>(null);
  /** How many key images were taken from the image on screen: its star is highlighted then. */
  const keyImageCount = useViewerStore((s) => selectPaneKeyImageCount(s, index));
  /** The active pane shows the toasts, inside itself, so they never cover another pane's Key image button. */
  const showsToast = useViewerStore((s) => s.activePane === index && s.mpr === null);
  // Given up if the image goes (another series, an error).
  if (picking && !isReady) setPicking(null);

  const chooseKeyImage = (mode: KeyImageMode, replace: boolean) => {
    if (mode === 'full' || mode === 'details') void saveKeyImage({ pane: index, withDetails: mode === 'details' }, replace);
    else setPicking({ mode, replace });
  };

  // Bumped when unreadable files may be readable again (Reconnect, Relink, re-import).
  const fileAccessRevision = useViewerStore((s) => s.fileAccessRevision);

  // Changes when the series or its set of images changes (or files may be
  // readable again), not on every regroup.
  const stackKey = series ? `${series.seriesInstanceUID}|${series.instanceIds.length}|${fileAccessRevision}` : null;

  // One viewport of the shared engine per mounted element, disabled with it.
  const attachElement = useCallback(
    (element: HTMLDivElement | null) => {
      if (!element) return;
      const viewportId = `pane-${index}`;
      const instance = StackViewportController.create(viewer, viewportId, element);
      tools.addViewport(viewportId, viewer.id);
      const detach = attachPane(index, instance);
      setController(instance);
      setElement(element);

      const observer = new ResizeObserver(() => instance.resize());
      observer.observe(element);

      return () => {
        observer.disconnect();
        detach();
        tools.removeViewport(viewportId, viewer.id);
        instance.destroy();
        setController(null);
        setElement(null);
      };
    },
    [index, viewer, tools],
  );

  // A new series: set the stack, starting at the requested image.
  useEffect(() => {
    if (!controller || !stackKey) return;
    const state = useViewerStore.getState();
    const current = selectPaneSeries(state, index);
    if (!current) return;

    // The files come from their source asynchronously; a newer series (or an
    // unmount) while they are fetched makes this request stale.
    let stale = false;
    state.setViewportLoading(index);
    resolveImageIds(current.instanceIds.map((id) => state.instances[id]?.fileId ?? ''))
      .then(
        (imageIds) => {
          if (stale) return null;
          return controller.showStack(stackKey, imageIds, useViewerStore.getState().panes[index]?.imageIndex ?? 0).then(
            (result) => {
              if (!result || stale) return;
              useViewerStore
                .getState()
                .setViewportDisplayed(result.index, controller.getViewState(), skippedNotice(result.skipped), index);
            },
            (error: unknown) => {
              if (stale) return;
              logLoadError('[DICOM Desk] Could not display series', error);
              useViewerStore.getState().setViewportError(DECODE_ERROR, index);
            },
          );
        },
        (error: unknown) => {
          if (stale) return;
          logLoadError('[DICOM Desk] Could not get the files for this series', error);
          useViewerStore
            .getState()
            .setViewportError(
              error instanceof FileUnavailableError
                ? error.message
                : 'The files for this series are no longer available. Please load them again.',
              index,
              sourceActionFor(error),
            );
        },
      );
    return () => {
      stale = true;
    };
  }, [controller, stackKey, index]);

  // Another image of the same series was requested (scrollbar, keys, report).
  // Wheel scrolling moves the viewport directly; the store then already
  // matches it and nothing happens here.
  useEffect(() => {
    if (!controller || controller.stackKey !== stackKey) return;
    if (controller.currentIndex === imageIndex) return;
    controller.showIndex(imageIndex).then(
      (result) => {
        if (!result) return;
        useViewerStore
          .getState()
          .setViewportDisplayed(result.index, controller.getViewState(), skippedNotice(result.skipped), index);
      },
      (error: unknown) => {
        logLoadError('[DICOM Desk] Could not display image', error);
        useViewerStore.getState().setViewportError(DECODE_ERROR, index);
      },
    );
  }, [controller, stackKey, imageIndex, index]);

  return (
    <>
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
        <ViewportOverlay pane={index} />
        {showLoupe && isReady && element && <ProbeLoupe element={element} />}
        {isReady && !magnifying && <TouchLoupe />}
        <ViewportStatus pane={index} />
        {isReady && !picking && (
          <KeyImageMenu captured={keyImageCount} onChoose={chooseKeyImage} onRemove={() => removePaneKeyImages(index)} />
        )}
        {picking && (
          <KeyImagePicker
            mode={picking.mode}
            onCancel={() => setPicking(null)}
            onPick={(region) => {
              setPicking(null);
              void saveKeyImage({ pane: index, region }, picking.replace);
            }}
          />
        )}
        {showsToast && <Toast inViewer />}
      </div>
      <SliceScrollbar pane={index} />
    </>
  );
}

/** A pane without a series: says how to fill it. */
function EmptyPane({ dropping }: { dropping: boolean }) {
  return (
    <div className="flex flex-1 items-center justify-center p-4 text-center text-[12px] leading-relaxed text-fg-faint">
      {dropping ? (
        <span className="text-fg">Drop to show this series here</span>
      ) : (
        <span>
          No series in this viewport.
          <br />
          Select one on the left, or drag it here.
        </span>
      )}
    </div>
  );
}

/**
 * One cell of the viewer layout. A click or touch makes it the active pane
 * (the one the toolbar, keys and series panel act on); a series card dropped
 * on it is shown here. Its frame colour matches the series card it shows.
 */
export function ViewportPane({
  index,
  count,
  viewer,
  tools,
  showLoupe,
  onHover,
}: PaneProps & { count: number; onHover: (pane: number | null) => void }) {
  const hasSeries = useViewerStore((s) => s.panes[index]?.seriesUID != null);
  const isActive = useViewerStore((s) => s.activePane === index);
  const setActivePane = useViewerStore((s) => s.setActivePane);
  const selectSeries = useViewerStore((s) => s.selectSeries);
  const [dropping, setDropping] = useState(false);
  const color = paneColor(index);
  const single = count === 1;

  const acceptsDrag = (event: DragEvent) => event.dataTransfer.types.includes(SERIES_DRAG_TYPE);

  return (
    <div
      role="group"
      aria-label={single ? 'Viewport' : `Viewport ${index + 1} of ${count}${isActive ? ' (active)' : ''}`}
      data-testid="viewport-pane"
      data-active={isActive || undefined}
      onPointerDownCapture={() => setActivePane(index)}
      onPointerEnter={() => onHover(index)}
      onPointerLeave={() => onHover(null)}
      onDragOver={(event) => {
        if (!acceptsDrag(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        setDropping(true);
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={(event) => {
        if (!acceptsDrag(event)) return;
        event.preventDefault();
        setDropping(false);
        const uid = event.dataTransfer.getData(SERIES_DRAG_TYPE);
        if (uid) selectSeries(uid, index);
      }}
      className={cn(
        'flex min-h-0 min-w-0 overflow-hidden rounded-sm border bg-black max-sm:rounded-none',
        dropping && 'ring-2 ring-inset',
      )}
      // The frame marks the pane; the active one is drawn at full strength.
      style={{
        borderColor: single || isActive ? color : `${color}59`,
        ...(dropping && { ['--tw-ring-color' as string]: color }),
      }}
    >
      {hasSeries ? (
        <PaneViewport index={index} viewer={viewer} tools={tools} showLoupe={showLoupe} />
      ) : (
        <EmptyPane dropping={dropping} />
      )}
    </div>
  );
}
