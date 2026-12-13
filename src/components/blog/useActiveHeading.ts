'use client';

import { useEffect, useState } from 'react';

/**
 * Which of the article's headings the reader is in: the last one to have
 * scrolled up past the sticky header, so a contents link, which scrolls its
 * heading to just below the header (blog.css), marks its own entry. Once the
 * page can scroll no further, the last heading in view, so a short last section
 * is marked too. None above the first heading.
 */
export function useActiveHeading(ids: string[]): string | null {
  const [active, setActive] = useState<string | null>(null);
  const key = ids.join('\n');

  useEffect(() => {
    const headings = key
      .split('\n')
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null);
    const first = headings[0];
    if (!first) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      // A little below where a contents link leaves its heading.
      const line = parseFloat(getComputedStyle(first).scrollMarginTop || '0') + 8;
      const root = document.documentElement;
      const atBottom = Math.ceil(window.scrollY + window.innerHeight) >= root.scrollHeight - 2;
      let current: string | null = null;
      for (const heading of headings) {
        const top = heading.getBoundingClientRect().top;
        if (top <= line || (atBottom && top < window.innerHeight)) current = heading.id;
      }
      setActive(current);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, [key]);

  return active;
}
