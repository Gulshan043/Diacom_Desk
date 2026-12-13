import Link from 'next/link';
import { cn } from '@/lib/cn';
import { blogHref } from '@/lib/blog/paths';
import type { BlogCategory } from '@/lib/blog/types';

const chip =
  'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11';

/** The blog's categories, as chips: only those with posts, and All. `current` is the category shown, if one is. */
export function CategoryNav({ categories, current }: { categories: BlogCategory[]; current?: string }) {
  const shown = categories.filter(({ count, slug }) => count > 0 || slug === current);
  if (shown.length === 0) return null;
  const links: { href: string; label: string; count?: number; active: boolean }[] = [
    { href: blogHref.home(), label: 'All', active: !current },
    ...shown.map(({ slug, name, count }) => ({ href: blogHref.category(slug), label: name, count, active: slug === current })),
  ];
  return (
    <nav aria-label="Categories">
      <ul className="flex flex-wrap gap-2">
        {links.map(({ href, label, count, active }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                chip,
                active
                  ? 'border-accent/60 bg-accent-soft text-fg'
                  : 'border-line text-fg-muted hover:border-line-strong hover:text-fg',
              )}
            >
              {label}
              {count !== undefined && (
                <span className="text-xs text-fg-faint tabular-nums">
                  <span className="sr-only">(</span>
                  {count}
                  <span className="sr-only"> {count === 1 ? 'article' : 'articles'})</span>
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
