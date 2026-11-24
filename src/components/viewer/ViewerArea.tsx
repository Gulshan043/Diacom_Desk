'use client';

import { LoaderCircle, MonitorX } from 'lucide-react';
import dynamic from 'next/dynamic';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { useCine } from '@/hooks/useCine';
import { useViewerShortcuts } from '@/hooks/useViewerShortcuts';
import { startEngine } from '@/services/engineService';
import { useViewerStore } from '@/store/viewerStore';

function ViewerMessage({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-1 items-center justify-center bg-black p-6 text-center text-[13px] text-fg-muted">
      <div className="flex max-w-sm flex-col items-center gap-3">
        {icon}
        {children}
      </div>
    </div>
  );
}

const spinner = <LoaderCircle aria-hidden className="size-5 animate-spin text-accent" />;

// Client-only: Cornerstone needs the DOM and WebGL, so the viewer is never
// server-rendered and its code is split from the initial bundle.
const ViewerGrid = dynamic(() => import('./ViewerGrid'), {
  ssr: false,
  loading: () => <ViewerMessage icon={spinner}>Loading viewer…</ViewerMessage>,
});

const MprView = dynamic(() => import('./MprView'), {
  ssr: false,
  loading: () => <ViewerMessage icon={spinner}>Loading MPR…</ViewerMessage>,
});

export function ViewerArea() {
  const engine = useViewerStore((s) => s.engine);

  if (engine.status === 'failed') {
    return (
      <ViewerMessage icon={<MonitorX aria-hidden className="size-8 text-danger" strokeWidth={1.5} />}>
        <p className="font-medium text-fg">Images cannot be displayed</p>
        <p className="leading-relaxed">{engine.message}</p>
        <Button size="sm" onClick={startEngine}>
          Try again
        </Button>
      </ViewerMessage>
    );
  }

  if (engine.status !== 'ready') {
    return <ViewerMessage icon={spinner}>Starting the imaging engine…</ViewerMessage>;
  }

  return <ReadyViewer />;
}

function ReadyViewer() {
  useViewerShortcuts();
  useCine();
  // MPR replaces the panes while open; they come back as they were when it closes.
  const isMprOpen = useViewerStore((s) => s.mpr !== null);
  return isMprOpen ? <MprView /> : <ViewerGrid />;
}
