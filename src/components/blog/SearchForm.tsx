import { Search } from 'lucide-react';
import { cn } from '@/lib/cn';
import { BLOG_PATH } from '@/lib/blog/paths';

/** Searches the blog: a plain form, so it works before (and without) the page's scripts. */
export function SearchForm({ query = '', className }: { query?: string; className?: string }) {
  return (
    <form role="search" action={`${BLOG_PATH}/search`} method="get" className={cn('flex w-full gap-2 sm:max-w-[22rem]', className)}>
      <label className="relative flex-1">
        <span className="sr-only">Search the blog</span>
        <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-faint" strokeWidth={1.75} />
        <input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Search guides…"
          maxLength={200}
          required
          className="h-11 w-full rounded-md border border-line bg-panel pr-3 pl-9 text-[0.9375rem] text-fg placeholder:text-fg-faint hover:border-line-strong focus-visible:border-accent focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-accent/40"
        />
      </label>
      <button
        type="submit"
        className="h-11 shrink-0 rounded-md border border-line-strong px-4 text-sm font-medium text-fg transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        Search
      </button>
    </form>
  );
}
