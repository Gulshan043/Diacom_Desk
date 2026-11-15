'use client';

import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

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
  onClick: () => void;
}) {
  const title = shortcut ? `${label} (${shortcut})` : label;
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={pressed}
      aria-expanded={expanded}
      aria-haspopup={expanded === undefined ? undefined : 'dialog'}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'relative flex h-full min-w-14 shrink-0 flex-col items-center justify-center gap-1 rounded-md px-1.5 transition-colors',
        'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent',
        'disabled:pointer-events-none disabled:opacity-40 @max-[68rem]:min-w-0 @max-[68rem]:px-1 @max-[58rem]:min-w-10',
        pressed
          ? 'bg-accent-soft text-accent ring-1 ring-accent/40 ring-inset'
          : tone === 'primary'
            ? 'text-accent hover:bg-accent-soft'
            : 'text-fg-muted hover:bg-raised hover:text-fg',
      )}
    >
      <Icon aria-hidden className="size-5" strokeWidth={1.6} />
      {/* Labels depend on the toolbar's own width (side panels may be open). */}
      <span
        aria-hidden
        className="text-[11px] leading-none font-medium whitespace-nowrap @max-[68rem]:text-[10px] @max-[58rem]:hidden"
      >
        {text}
      </span>
      {badge}
    </button>
  );
}
