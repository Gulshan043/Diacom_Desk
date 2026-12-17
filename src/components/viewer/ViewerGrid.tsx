'use client';

import { useCallback, useState } from 'react';
import { PHONE_QUERY, useMediaQuery } from '@/hooks/useMediaQuery';
import { ViewerEngine } from '@/lib/cornerstone/stackViewport';
import { ViewportTools } from '@/lib/cornerstone/viewportTools';
import { attachTools } from '@/services/viewerService';
import { useViewerStore } from '@/store/viewerStore';
import { ViewportPane } from './ViewportPane';

interface Setup {
  viewer: ViewerEngine;
  tools: ViewportTools;
}

/**
 * The image panes in their rows and columns. Owns the rendering engine and
 * tool group the panes share. Loaded with next/dynamic (ssr: false): it is
 * only ever rendered in the browser after Cornerstone has been initialised.
 */
export default function ViewerGrid() {
  const [setup, setSetup] = useState<Setup | null>(null);
  const layout = useViewerStore((s) => s.layout);
  const count = useViewerStore((s) => s.panes.length);
  const activePane = useViewerStore((s) => s.activePane);
  const probing = useViewerStore((s) => s.activeTool === 'Probe');
  // On a phone the touch loupe above the finger does this job; a corner loupe as well would cover the image.
  const isPhone = useMediaQuery(PHONE_QUERY);
  // The magnifier follows the mouse into a pane; otherwise it stays on the active one.
  const [hoveredPane, setHoveredPane] = useState<number | null>(null);
  const loupePane = hoveredPane ?? activePane;

  // Created with the grid element and destroyed with it.
  const attachGrid = useCallback((element: HTMLDivElement | null) => {
    if (!element) return;
    const viewer = ViewerEngine.create();
    const tools = ViewportTools.create();
    const detach = attachTools(tools);
    setSetup({ viewer, tools });
    return () => {
      setSetup(null);
      detach();
      tools.destroy();
      viewer.destroy();
    };
  }, []);

  return (
    <div
      ref={attachGrid}
      className="grid min-h-0 flex-1 gap-1 bg-sunken p-1 max-sm:gap-0.5 max-sm:p-0"
      style={{
        gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
      }}
    >
      {setup &&
        Array.from({ length: count }, (_, index) => (
          <ViewportPane
            key={index}
            index={index}
            count={count}
            viewer={setup.viewer}
            tools={setup.tools}
            showLoupe={probing && !isPhone && loupePane === index}
            onHover={setHoveredPane}
          />
        ))}
    </div>
  );
}
