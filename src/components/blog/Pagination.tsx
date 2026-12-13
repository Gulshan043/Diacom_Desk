import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/cn';

const item =
  'flex h-10 min-w-10 items-center justify-center rounded-md px-2 text-sm tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:h-11 pointer-coarse:min-w-11';

/** The pages to number: the first, the last, and two either side of this one; null is a gap. */
export function pageNumbers(page: number, totalPages: number): (number | null)[] {
  const pages: (number | null)[] = [];
  for (let n = 1; n <= totalPages; n++) {
    if (n === 1 || n === totalPages || Math.abs(n - page) <= 2) pages.push(n);
    else if (pages.at(-1) !== null) pages.push(null);
  }
  return pages;
}

/** ‹ 1 2 3 › under a list that does not fit on one page. */
export function Pagination({ page, totalPages, hrefFor }: { page: number; totalPages: number; hrefFor: (page: number) => string }) {
  if (totalPages <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-14 flex justify-center">
      <ul className="flex flex-wrap items-center gap-1">
        <li>
          {page > 1 ? (
            <Link href={hrefFor(page - 1)} rel="prev" aria-label="Previous page" className={cn(item, 'text-fg-muted hover:bg-hover hover:text-fg')}>
              <ChevronLeft aria-hidden className="size-4" strokeWidth={1.75} />
            </Link>
          ) : (
            <span aria-hidden className={cn(item, 'text-fg-faint/50')}>
              <ChevronLeft className="size-4" strokeWidth={1.75} />
            </span>
          )}
        </li>
        {pageNumbers(page, totalPages).map((n, i) =>
          n === null ? (
            <li key={`gap-${i}`} aria-hidden className={cn(item, 'text-fg-faint')}>
              …
            </li>
          ) : (
            <li key={n}>
              <Link
                href={hrefFor(n)}
                aria-label={`Page ${n}`}
                aria-current={n === page ? 'page' : undefined}
                className={cn(item, n === page ? 'bg-accent-soft font-medium text-fg' : 'text-fg-muted hover:bg-hover hover:text-fg')}
              >
                {n}
              </Link>
            </li>
          ),
        )}
        <li>
          {page < totalPages ? (
            <Link href={hrefFor(page + 1)} rel="next" aria-label="Next page" className={cn(item, 'text-fg-muted hover:bg-hover hover:text-fg')}>
              <ChevronRight aria-hidden className="size-4" strokeWidth={1.75} />
            </Link>
          ) : (
            <span aria-hidden className={cn(item, 'text-fg-faint/50')}>
              <ChevronRight className="size-4" strokeWidth={1.75} />
            </span>
          )}
        </li>
      </ul>
    </nav>
  );
}
