'use client';

import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { TocEntry } from '@/lib/blog/types';
import { useActiveHeading } from './useActiveHeading';

/** `active`: the section being read, marked on the rail's line (TableOfContents). */
function Entries({ toc, active }: { toc: TocEntry[]; active?: string | null }) {
  return (
    <ol className="space-y-0.5">
      {toc.map(({ id, text, level }) => {
        const current = id === active;
        return (
          <li key={id}>
            <a
              href={`#${id}`}
              aria-current={current ? 'location' : undefined}
              className={cn(
                'relative block rounded-md py-1.5 text-sm leading-snug transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-accent pointer-coarse:py-2.5',
                level === 3 && 'pl-4 text-[0.8125rem]',
                current
                  ? // Over the rail's 1px line, 1rem to the left (and no further: the rail clips): a 2px bar.
                    'text-accent-strong before:absolute before:inset-y-1 before:-left-[calc(1rem+1px)] before:w-0.5 before:rounded-full before:bg-accent'
                  : 'text-fg-muted',
              )}
            >
              {text}
            </a>
          </li>
        );
      })}
    </ol>
  );
}

/** The article's sections, beside it on wide screens, the one being read marked. */
export function TableOfContents({ toc }: { toc: TocEntry[] }) {
  const active = useActiveHeading(toc.map(({ id }) => id));
  if (toc.length === 0) return null;
  return (
    <nav aria-labelledby="toc-heading">
      <h2 id="toc-heading" className="font-mono text-xs tracking-[0.08em] text-fg-muted uppercase">
        On this page
      </h2>
      <div className="mt-3 border-l border-line pl-4">
        <Entries toc={toc} active={active} />
      </div>
    </nav>
  );
}

/** The same, folded into a box above the article on narrower screens. */
export function TableOfContentsBox({ toc, className }: { toc: TocEntry[]; className?: string }) {
  if (toc.length === 0) return null;
  return (
    <details className={cn('group rounded-lg border border-line bg-panel', className)}>
      <summary className="flex min-h-12 list-none items-center justify-between gap-4 rounded-lg px-4 text-[0.9375rem] font-medium focus-visible:outline-2 focus-visible:outline-accent [&::-webkit-details-marker]:hidden">
        On this page
        <ChevronDown aria-hidden className="size-4 text-fg-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" strokeWidth={1.75} />
      </summary>
      <nav aria-label="On this page" className="border-t border-line px-4 py-3">
        <Entries toc={toc} />
      </nav>
    </details>
  );
}
