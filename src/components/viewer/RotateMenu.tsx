'use client';

import { RotateCcw, RotateCw, RotateCwSquare, Undo2 } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { useAnchoredPopup } from '@/hooks/useAnchoredPopup';
import { cn } from '@/lib/cn';
import { TRANSFORM_ACTIONS, isIdentity, type TransformAction } from '@/lib/viewTransform';
import { transformView } from '@/services/viewerService';
import { useViewerStore } from '@/store/viewerStore';
import { ToolbarButton } from './ToolbarButton';

/** Two triangles mirrored across a dashed axis (lucide has no flip icon); vertical turns it a quarter. */
function FlipIcon({ vertical = false }: { vertical?: boolean }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinejoin="round"
      className={cn('size-4', vertical && 'rotate-90')}
    >
      <path d="M12 3v18" strokeDasharray="2 2.5" strokeLinecap="round" />
      <path d="M9 5 3 19h6z" fill="currentColor" fillOpacity={0.35} />
      <path d="m15 5 6 14h-6z" />
    </svg>
  );
}

const ICONS: Record<TransformAction, () => ReactNode> = {
  rotateRight: () => <RotateCw aria-hidden className="size-4" strokeWidth={1.6} />,
  rotateLeft: () => <RotateCcw aria-hidden className="size-4" strokeWidth={1.6} />,
  flipHorizontal: () => <FlipIcon />,
  flipVertical: () => <FlipIcon vertical />,
  clear: () => <Undo2 aria-hidden className="size-4" strokeWidth={1.6} />,
};

/**
 * Rotate menu: turns the active pane's image a quarter turn either way,
 * mirrors it, or restores it (Clear Transform). Each entry shows its key.
 * Rotation and flips stay while scrolling; Reset View also clears them.
 */
export function RotateMenu({ disabled, hint }: { disabled: boolean; hint?: string }) {
  const [open, setOpen] = useState(false);
  // Clear Transform only does something when the image is turned or mirrored.
  const transformed = useViewerStore((s) => s.viewport.status === 'ready' && !isIdentity(s.viewport.view.transform));

  // Fixed under its button; outside clicks and Escape close.
  const { anchorRef, popupRef, position, close } = useAnchoredPopup(open, () => setOpen(false));

  // Opening focuses the first entry, for the keyboard.
  useEffect(() => {
    if (open) popupRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus();
  }, [open, popupRef]);

  // Closed if the button becomes unavailable (MPR opened, image unloaded).
  if (open && disabled) setOpen(false);

  const choose = (action: TransformAction) => {
    transformView(action);
    close(true);
  };

  // Arrow keys move between entries. Handled here so they do not also scroll the slices.
  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = [...(popupRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    const moves: Partial<Record<string, number>> = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 };
    const next = moves[event.key];
    if (next !== undefined) {
      event.preventDefault();
      event.nativeEvent.stopImmediatePropagation();
      items[(next + items.length) % items.length]?.focus();
    } else if (event.key === 'Tab') {
      close();
    }
  };

  return (
    <div ref={anchorRef} className="h-full max-sm:w-full">
      <ToolbarButton
        icon={RotateCwSquare}
        label="Rotate and flip"
        text="Rotate"
        expanded={open}
        popup="menu"
        pressed={open}
        disabled={disabled}
        hint={hint}
        onClick={() => (open ? close() : setOpen(true))}
      />
      {open && (
        <div
          ref={popupRef}
          role="menu"
          aria-label="Rotate and flip"
          onKeyDown={onMenuKeyDown}
          className="fixed z-50 min-w-60 rounded-lg border border-line-strong bg-panel p-1 shadow-2xl shadow-black/60"
          style={position}
        >
          {TRANSFORM_ACTIONS.map(({ action, label, arrowKey, shortcut }) => (
            <button
              key={action}
              type="button"
              role="menuitem"
              aria-keyshortcuts={arrowKey && `Control+${arrowKey}`}
              disabled={action === 'clear' && !transformed}
              onClick={() => choose(action)}
              className={cn(
                'flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left text-[13px] text-fg transition-colors',
                'hover:bg-raised focus-visible:bg-raised focus-visible:outline-none disabled:opacity-40 disabled:hover:bg-transparent',
                action === 'clear' && 'mt-1 border-t border-line pt-2.5',
              )}
            >
              <span className="text-fg-muted">{ICONS[action]()}</span>
              <span className="flex-1">{label}</span>
              {shortcut && <kbd className="font-sans text-[11px] text-fg-muted tabular-nums">{shortcut}</kbd>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
