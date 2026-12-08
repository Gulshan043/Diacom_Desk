'use client';

import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from 'react';

/**
 * A toolbar popup (the layout picker, the Rotate and Measurement menus): placed under its
 * button, closed by a click outside or Escape.
 *
 * The toolbar scrolls sideways, which would clip an absolutely placed popup,
 * so the popup is fixed to the window under its button, centred on it and
 * kept on screen; above it when the toolbar sits at the bottom (phones).
 *
 * `dismiss` closes the popup (state only). Escape also returns focus to the
 * button that opens it, as does the returned `close(true)`.
 *
 * `placement` is for a button elsewhere (in a corner of a pane): `above`
 * puts the popup over the button when it fits, `alignEnd` lines up their
 * right edges instead of their centres, `alignStart` their left edges (a
 * dropdown list under its field).
 */
export function useAnchoredPopup(
  open: boolean,
  dismiss: () => void,
  placement: { above?: boolean; alignEnd?: boolean; alignStart?: boolean } = {},
) {
  const { above = false, alignEnd = false, alignStart = false } = placement;
  const anchorRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<CSSProperties>({});

  const close = (refocus = false) => {
    dismiss();
    // A split button has two buttons; focus goes to the one that opens the popup.
    const anchor = anchorRef.current;
    if (refocus) (anchor?.querySelector<HTMLElement>('[aria-haspopup]') ?? anchor?.querySelector('button'))?.focus();
  };
  const onClose = useEffectEvent(close);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const anchor = anchorRef.current?.getBoundingClientRect();
      const width = popupRef.current?.offsetWidth ?? 0;
      if (!anchor) return;
      const start = alignStart
        ? anchor.left
        : alignEnd
          ? anchor.right - width
          : anchor.left + anchor.width / 2 - width / 2;
      const left = Math.min(Math.max(8, start), window.innerWidth - width - 8);
      const height = popupRef.current?.offsetHeight ?? 0;
      const fitsBelow = anchor.bottom + 6 + height <= window.innerHeight - 8;
      const fitsAbove = anchor.top - 6 - height >= 8;
      const below = above ? !fitsAbove && fitsBelow : fitsBelow;
      setPosition({ top: below ? anchor.bottom + 6 : Math.max(8, anchor.top - height - 6), left });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open, above, alignEnd, alignStart]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!popupRef.current?.contains(target) && !anchorRef.current?.contains(target)) onClose(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose(true);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  return { anchorRef, popupRef, position, close };
}

/**
 * Keyboard for a toolbar menu: arrow keys, Home and End move between its
 * entries (handled here so they do not also scroll the slices); Tab closes it.
 */
export function onMenuKeyDown(
  event: ReactKeyboardEvent<HTMLDivElement>,
  popupRef: RefObject<HTMLDivElement | null>,
  close: () => void,
): void {
  const items = [...(popupRef.current?.querySelectorAll<HTMLButtonElement>('[role^="menuitem"]:not(:disabled)') ?? [])];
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
}
