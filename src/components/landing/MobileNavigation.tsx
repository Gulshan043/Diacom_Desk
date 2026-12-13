'use client';

import { Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { ThemeToggle } from './ThemeToggle';

const MENU_ID = 'landing-menu';

/** The header's links on narrow screens: a button, and the list it drops below the header. */
export function MobileNavigation({ links }: { links: { href: string; label: string; current: boolean }[] }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const Icon = open ? X : Menu;
  return (
    <div className="lg:hidden">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={MENU_ID}
        aria-label={open ? 'Close menu' : 'Open menu'}
        onClick={() => setOpen(!open)}
        className="flex size-11 items-center justify-center rounded-full text-fg-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
      >
        <Icon aria-hidden className="size-5" strokeWidth={1.75} />
      </button>
      {/* Below the header's pill, which it is placed against, as wide. */}
      <nav
        id={MENU_ID}
        aria-label="Main"
        hidden={!open}
        className="absolute inset-x-0 top-full mt-2 max-h-[calc(100dvh-6rem)] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-panel p-2 shadow-[0_12px_32px_rgb(0_0_0/0.4)] [@media(max-height:30rem)]:max-h-none in-data-[theme=light]:shadow-[0_12px_32px_rgb(15_23_42/0.12)]"
      >
        <ul>
          {links.map(({ href, label, current }) => (
            <li key={href}>
              <a
                href={href}
                aria-current={current ? 'page' : undefined}
                onClick={() => setOpen(false)}
                className={cn(
                  'flex min-h-12 items-center rounded-xl px-3 text-base hover:bg-hover focus-visible:outline-2 focus-visible:outline-accent',
                  current ? 'font-medium text-accent-strong' : 'text-fg',
                )}
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
        {/* The header's theme switch, on phones, where the header has no room for it. The whole row works it. */}
        <div className="mt-1 border-t border-line pt-1 sm:hidden">
          <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4 rounded-xl px-3 text-base text-fg hover:bg-hover">
            Light theme
            <ThemeToggle />
          </label>
        </div>
      </nav>
    </div>
  );
}
