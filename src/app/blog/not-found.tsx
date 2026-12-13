import Link from 'next/link';
import { SearchForm } from '@/components/blog/SearchForm';
import { COLUMN, Eyebrow } from '@/components/landing/Section';
import { cn } from '@/lib/cn';
import { blogHref } from '@/lib/blog/paths';

/** An article, category or page the blog does not have (or no longer has). */
export default function BlogNotFound() {
  return (
    <div className={cn(COLUMN, 'py-16 sm:py-24')}>
      <Eyebrow>404</Eyebrow>
      <h1 className="mt-3 text-[clamp(2rem,4.2vw,3rem)] leading-[1.1] font-semibold tracking-[-0.03em]">This page is not in the blog</h1>
      <p className="mt-4 max-w-[36rem] text-[1.0625rem] leading-relaxed text-fg-muted">
        It may have moved, or the address may be mistyped. Search the guides, or{' '}
        <Link href={blogHref.home()} className="text-accent-strong underline underline-offset-4">
          see the latest articles
        </Link>
        .
      </p>
      <SearchForm className="mt-8" />
    </div>
  );
}
