'use client';

import { Moon, Sun } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { cn } from '@/lib/cn';
import { THEME_STORAGE_KEY } from '@/lib/theme';

/** Tells every switch on the page (the header's, the menu's) that the theme changed. */
const CHANGE = 'dicom-desk:themechange';

function applyTheme(light: boolean) {
  if (light) document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
}

function subscribe(onChange: () => void) {
  // A choice made in another tab of the site: this one follows.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
    applyTheme(event.newValue === 'light');
    onChange();
  };
  window.addEventListener(CHANGE, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(CHANGE, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

const isLight = () => document.documentElement.dataset.theme === 'light';

function setLight(light: boolean) {
  applyTheme(light);
  try {
    if (light) localStorage.setItem(THEME_STORAGE_KEY, 'light');
    else localStorage.removeItem(THEME_STORAGE_KEY);
  } catch {
    // Storage refused (private mode, settings): the choice lasts for this page only.
  }
  window.dispatchEvent(new Event(CHANGE));
}

/**
 * A switch between the dark and light themes: the knob shows the theme in use,
 * a moon on the left or a sun on the right. Its position follows data-theme in
 * CSS, so it is right from the first paint; the switch's state for assistive
 * technology follows once the page runs.
 */
export function ThemeToggle({ className }: { className?: string }) {
  const light = useSyncExternalStore(subscribe, isLight, () => false);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={light}
      aria-label="Light theme"
      title={light ? 'Switch to the dark theme' : 'Switch to the light theme'}
      onClick={() => setLight(!light)}
      className={cn(
        'relative flex h-7 w-12 shrink-0 items-center rounded-full border border-line-strong bg-raised p-0.5 transition-colors',
        'hover:border-fg-faint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        'in-data-[theme=light]:border-accent in-data-[theme=light]:bg-accent',
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          'flex size-5.5 items-center justify-center rounded-full bg-fg text-canvas shadow-sm transition-transform motion-reduce:transition-none',
          'in-data-[theme=light]:translate-x-5 in-data-[theme=light]:bg-white in-data-[theme=light]:text-accent',
        )}
      >
        <Moon className="size-3.5 in-data-[theme=light]:hidden" strokeWidth={2} />
        <Sun className="hidden size-3.5 in-data-[theme=light]:block" strokeWidth={2} />
      </span>
    </button>
  );
}
