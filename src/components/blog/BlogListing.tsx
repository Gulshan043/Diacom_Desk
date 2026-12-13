import type { ReactNode } from 'react';
import { COLUMN, Eyebrow } from '@/components/landing/Section';
import { cn } from '@/lib/cn';
import type { BlogCategory, BlogPage, BlogSummary } from '@/lib/blog/types';
import { BlogCard } from './BlogCard';
import { BlogCta } from './BlogCta';
import { CategoryNav } from './CategoryNav';
import { Pagination } from './Pagination';
import { SearchForm } from './SearchForm';

const listHeading = 'font-mono text-xs tracking-[0.08em] text-fg-muted uppercase';

/**
 * A page of posts: the heading, search and categories, then the featured
 * posts (the blog's first page only), the cards, and the pages after them.
 * The blog's home, its categories, tags and search results are all this.
 */
export function BlogListing({
  eyebrow = 'Blog',
  title,
  description,
  categories,
  category,
  query,
  featured = [],
  posts,
  listTitle,
  hrefFor,
  empty,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  categories: BlogCategory[];
  /** The category shown, if one is. */
  category?: string;
  /** The search, if this is its results. */
  query?: string;
  featured?: BlogSummary[];
  posts: BlogPage;
  /** Above the cards, such as "Latest articles". */
  listTitle: string;
  hrefFor: (page: number) => string;
  /** Said when there are no posts. */
  empty: ReactNode;
}) {
  const shownFeatured = new Set(featured.map(({ slug }) => slug));
  const cards = posts.items.filter(({ slug }) => !shownFeatured.has(slug));
  return (
    <>
      <div className={cn(COLUMN, 'pt-8 sm:pt-12 lg:pt-16')}>
        <header className="border-b border-line pb-8 sm:pb-10">
          <Eyebrow>{eyebrow}</Eyebrow>
          <h1 className="mt-3 max-w-[22ch] text-[clamp(2rem,4.2vw,3.25rem)] leading-[1.08] font-semibold tracking-[-0.03em] text-balance">
            {title}
          </h1>
          {description && (
            <p className="mt-4 max-w-[40rem] text-[1.0625rem] leading-relaxed text-pretty text-fg-muted lg:text-lg">{description}</p>
          )}
          <div className="mt-7 flex flex-col-reverse gap-5 lg:flex-row lg:items-start lg:justify-between lg:gap-10">
            <CategoryNav categories={categories} current={category} />
            <SearchForm query={query} className="shrink-0" />
          </div>
        </header>

        {featured.length > 0 && (
          <section aria-labelledby="featured-heading" className="border-b border-line py-10 sm:py-12">
            <h2 id="featured-heading" className={listHeading}>
              Featured
            </h2>
            <div className="mt-6 grid gap-12">
              {featured.map((post, i) => (
                <BlogCard key={post.slug} post={post} feature preload={i === 0} />
              ))}
            </div>
          </section>
        )}

        {/* Left out when the featured posts were all there was to show. */}
        {(cards.length > 0 || posts.items.length === 0) && (
          <section aria-labelledby="posts-heading" className="pt-10 sm:pt-12">
            <h2 id="posts-heading" className={listHeading}>
              {listTitle}
            </h2>
            {cards.length > 0 ? (
              <div className="mt-6 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
                {cards.map((post, i) => (
                  <BlogCard key={post.slug} post={post} preload={featured.length === 0 && i === 0} />
                ))}
              </div>
            ) : (
              <div className="mt-6 max-w-[40rem] text-[1.0625rem] leading-relaxed text-fg-muted">{empty}</div>
            )}
            <Pagination page={posts.page} totalPages={posts.totalPages} hrefFor={hrefFor} />
          </section>
        )}
      </div>
      <BlogCta />
    </>
  );
}
