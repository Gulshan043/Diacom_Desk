'use client';

import { LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/cn';
import { startEngine } from '@/services/engineService';
import { useViewerStore, type EngineState } from '@/store/viewerStore';

interface BadgeView {
  label: string;
  tone: 'ok' | 'warn' | 'danger' | 'pending';
  description: string;
}

function describe(engine: EngineState): BadgeView {
  switch (engine.status) {
    case 'idle':
    case 'initializing':
      return { label: 'Starting', tone: 'pending', description: 'Starting the Cornerstone3D imaging engine' };
    case 'failed':
      return { label: 'Engine error', tone: 'danger', description: `${engine.message} Click to retry.` };
    case 'ready':
      if (engine.backend === 'cpu') {
        return {
          label: 'CPU',
          tone: 'warn',
          description: 'WebGL is unavailable, so images are rendered on the CPU. Interaction may be slower.',
        };
      }
      if (engine.softwareRasterizer) {
        return {
          label: 'GPU · software',
          tone: 'warn',
          description: `WebGL runs on a software rasteriser${engine.renderer ? ` (${engine.renderer})` : ''}. Rendering may be slow.`,
        };
      }
      return {
        label: 'GPU',
        tone: 'ok',
        description: `WebGL rendering${engine.renderer ? ` on ${engine.renderer}` : ''}`,
      };
  }
}

const dotTone = {
  ok: 'bg-ok',
  warn: 'bg-warn',
  danger: 'bg-danger',
  pending: 'bg-fg-faint',
} as const;

/** `compact` drops the "Renderer" label, for narrow columns. */
export function EngineStatusBadge({ compact = false }: { compact?: boolean }) {
  const engine = useViewerStore((s) => s.engine);
  const view = describe(engine);
  const isFailed = engine.status === 'failed';
  const isPending = view.tone === 'pending';

  return (
    <button
      type="button"
      onClick={isFailed ? startEngine : undefined}
      disabled={!isFailed}
      title={view.description}
      aria-label={`Imaging engine: ${view.label}. ${view.description}`}
      className={cn(
        'inline-flex h-7 items-center gap-1.5 rounded-full border border-line px-2.5 text-[11px] max-sm:gap-1 max-sm:px-2 font-medium text-fg-muted',
        'focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-default',
        isFailed && 'border-danger/40 text-danger hover:bg-danger/10',
      )}
    >
      {isPending ? (
        <LoaderCircle aria-hidden className="size-3 animate-spin" />
      ) : (
        <span aria-hidden className={cn('size-1.5 rounded-full', dotTone[view.tone])} />
      )}
      <span className={cn('max-sm:hidden', compact && 'hidden')}>Renderer</span>
      <span className="text-fg">{view.label}</span>
    </button>
  );
}
