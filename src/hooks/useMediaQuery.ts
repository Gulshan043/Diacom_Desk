'use client';

import { useCallback, useSyncExternalStore } from 'react';

/** Phones: below Tailwind's `sm` breakpoint, where `max-sm:` classes apply. */
export const PHONE_QUERY = 'not all and (min-width: 40rem)';

/** Whether a media query matches, following changes (a turned phone, a resized window); false on the server. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
