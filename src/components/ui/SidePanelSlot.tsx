import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface SidePanelSlotProps {
  side: 'left' | 'right';
  open: boolean;
  /** Width classes while open (the panel's own width). */
  width: string;
  /** Width classes while closed: the panel's width below lg (it slides off), none from lg. */
  closedWidth: string;
  /** For CSS variables the width classes read (e.g. a width the user chose). */
  style?: CSSProperties;
  children: ReactNode;
}

/**
 * Where a side panel lives, so it can slide open and closed instead of
 * appearing and vanishing. The panel stays mounted:
 *
 * - From lg the slot is part of the row and its width animates, so the image
 *   area widens and narrows smoothly with it. The panel keeps its own width
 *   and sits against the image side, so it slides rather than squashes.
 * - Below lg the slot is an overlay over the image, sliding in from its edge.
 *
 * Closed, it is inert (no focus, no clicks, hidden from assistive technology)
 * and becomes invisible once the slide has finished. Reduced-motion users get
 * no animation, and neither does a panel being resized (data-resizing), so its
 * edge stays under the pointer.
 */
export function SidePanelSlot({ side, open, width, closedWidth, style, children }: SidePanelSlotProps) {
  return (
    <div
      inert={!open}
      data-state={open ? 'open' : 'closed'}
      style={style}
      className={cn(
        'flex shrink-0 overflow-hidden',
        'transition-[width,translate,visibility] duration-200 ease-out motion-reduce:transition-none data-resizing:transition-none',
        // The panel hugs the image side, so it slides out away from the image.
        side === 'left' ? 'justify-end' : 'justify-start',
        'max-lg:absolute max-lg:inset-y-0 max-lg:z-20',
        side === 'left' ? 'max-lg:left-0' : 'max-lg:right-0',
        open ? width : closedWidth,
        !open && 'invisible',
        !open && (side === 'left' ? 'max-lg:-translate-x-full' : 'max-lg:translate-x-full'),
      )}
    >
      {children}
    </div>
  );
}
