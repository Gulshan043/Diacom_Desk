import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { TocEntry } from '@/lib/blog/types';

function Entries({ toc }: { toc: TocEntry[] }) {
  return (
    <ol className="space-y-0.5">
      {toc.map(({ id, text, level }) => (
        <li key={id}>
          <a
            href={`#${id}`}
            className={cn(
              'block rounded-md py-1.5 text-sm leading-snug text-fg-muted transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-accent pointer-coarse:py-2.5',
              level === 3 && 'pl-4 text-[0.8125rem]',
            )}
          >
            {text}
          </a>
        </li>
      ))}
    </ol>
  );
}

/** The article's sections, beside it on wide screens. */
export function TableOfContents({ toc }: { toc: TocEntry[] }) {
  if (toc.length === 0) return null;
  return (
    <nav aria-labelledby="toc-heading">
      <h2 id="toc-heading" className="font-mono text-xs tracking-[0.08em] text-fg-muted uppercase">
        On this page
      </h2>
      <div className="mt-3 border-l border-line pl-4">
        <Entries toc={toc} />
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
