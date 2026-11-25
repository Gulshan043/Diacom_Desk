'use client';

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

/**
 * A toolbar popup (the layout picker, the Rotate menu): placed under its
 * button, closed by a click outside or Escape.
 *
 * The toolbar scrolls sideways, which would clip an absolutely placed popup,
 * so the popup is fixed to the window under its button, centred on it and
 * kept on screen; above it when the toolbar sits at the bottom (phones).
 *
 * `dismiss` closes the popup (state only). Escape also returns focus to the
 * button, as does the returned `close(true)`.
 */
export function useAnchoredPopup(open: boolean, dismiss: () => void) {
  const anchorRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<CSSProperties>({});

  const close = (refocus = false) => {
    dismiss();
    if (refocus) anchorRef.current?.querySelector('button')?.focus();
  };
  const onClose = useEffectEvent(close);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const anchor = anchorRef.current?.getBoundingClientRect();
      const width = popupRef.current?.offsetWidth ?? 0;
      if (!anchor) return;
      const left = Math.min(Math.max(8, anchor.left + anchor.width / 2 - width / 2), window.innerWidth - width - 8);
      const height = popupRef.current?.offsetHeight ?? 0;
      const fitsBelow = anchor.bottom + 6 + height <= window.innerHeight - 8;
      setPosition({ top: fitsBelow ? anchor.bottom + 6 : Math.max(8, anchor.top - height - 6), left });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open]);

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
