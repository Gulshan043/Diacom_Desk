'use client';

import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useViewerStore } from '@/store/viewerStore';

/** A toolbar button: icon with a short label under it. */
export function ToolbarButton({
  icon: Icon,
  label,
  text,
  shortcut,
  pressed,
  disabled,
  badge,
  tone = 'default',
  expanded,
  popup = 'dialog',
  hint,
  className,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  text: string;
  shortcut?: string;
  pressed?: boolean;
  disabled?: boolean;
  badge?: ReactNode;
  tone?: 'default' | 'primary';
  /** For a button that opens a popup: whether it is open. */
  expanded?: boolean;
  /** What kind of popup it opens (with `expanded`). */
  popup?: 'dialog' | 'menu';
  /** Why the button is disabled, shown as its tooltip (the button stays hoverable). */
  hint?: string;
  className?: string;
  onClick: () => void;
}) {
  const title = shortcut ? `${label} (${shortcut})` : label;
  // A disabled button with a hint stays hoverable so its tooltip can say why.
  const explained = disabled && hint !== undefined;
  return (
    <button
      type="button"
      title={explained ? `${title}: ${hint}` : title}
      aria-label={explained ? `${title}. ${hint}` : title}
      aria-disabled={explained || undefined}
      aria-pressed={pressed}
      aria-expanded={expanded}
      aria-haspopup={expanded === undefined ? undefined : popup}
      disabled={disabled && !explained}
      // Touch has no hover tooltip: a tap on an unavailable button says why.
      onClick={explained ? () => useViewerStore.getState().showToast(hint) : onClick}
      className={cn(
        'relative flex h-full min-w-12 shrink-0 flex-col items-center justify-center gap-1 rounded-md px-1.5 transition-colors',
        'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent',
        'disabled:pointer-events-none disabled:opacity-40 aria-disabled:cursor-not-allowed aria-disabled:opacity-40 @max-[68rem]:min-w-0 @max-[68rem]:px-1 @max-[58rem]:min-w-10',
        explained
          ? 'text-fg-muted'
          : pressed
          ? 'bg-accent-soft text-accent ring-1 ring-accent/40 ring-inset'
          : tone === 'primary'
            ? 'text-accent hover:bg-accent-soft'
            : 'text-fg-muted hover:bg-raised hover:text-fg',
        className,
      )}
    >
      <Icon aria-hidden className="size-4" strokeWidth={1.6} />
      {/* Labels depend on the toolbar's own width (side panels may be open). */}
      <span
        aria-hidden
        className="text-[10px] leading-none font-medium whitespace-nowrap @max-[68rem]:text-[9px] @max-[58rem]:hidden"
      >
        {text}
      </span>
      {badge}
    </button>
  );
}
