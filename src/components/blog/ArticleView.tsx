import { ChevronRight, Info } from 'lucide-react';
import Link from 'next/link';
import { OpenAppLink } from '@/components/landing/OpenAppLink';
import { COLUMN } from '@/components/landing/Section';
import { cn } from '@/lib/cn';
import { blogHref, sitePath } from '@/lib/blog/paths';
import type { BlogArticle } from '@/lib/blog/types';
import { ArticleBody } from './ArticleBody';
import { BlogCard, PostMeta } from './BlogCard';
import { BlogImage } from './BlogImage';
import { JsonLd } from './JsonLd';
import { TableOfContents, TableOfContentsBox } from './TableOfContents';

const DAY = 24 * 60 * 60 * 1000;
const DATE = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

/** Home › Blog › Category: the way back up. The article itself is the heading below it. */
function Breadcrumbs({ crumbs }: { crumbs: BlogArticle['seo']['breadcrumbs'] }) {
  const up = crumbs.slice(0, -1);
  if (up.length === 0) return null;
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm text-fg-muted">
        {up.map(({ name, url }, i) => (
          <li key={url} className="flex items-center gap-1.5">
            {i > 0 && <ChevronRight aria-hidden className="size-3.5 text-fg-faint" strokeWidth={1.75} />}
            <Link
              href={sitePath(url)}
              className="rounded-sm transition-colors hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              {name}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('flex shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent-strong', className)}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

/** Who wrote it, when, and how long it takes to read; when it was changed since, if it was. */
function Byline({ article }: { article: BlogArticle }) {
  const published = Date.parse(article.publishDateIso);
  const updated = Date.parse(article.updatedAtIso);
  const wasUpdated = Number.isFinite(updated) && Number.isFinite(published) && updated - published > DAY;
  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
      <p className="flex items-center gap-3 text-[0.9375rem]">
        <Avatar name={article.author} className="size-9 text-sm" />
        <span>
          <span className="font-medium text-fg">{article.author}</span>
          {article.authorRole && <span className="text-fg-muted"> · {article.authorRole}</span>}
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-x-4 text-sm text-fg-muted">
        <PostMeta post={article} />
        {wasUpdated && (
          <p>
            Updated <time dateTime={article.updatedAtIso}>{DATE.format(updated)}</time>
          </p>
        )}
      </div>
    </div>
  );
}

function KeyTakeaways({ items }: { items: string[] }) {
  if (items.length === 0) return null;
  return (
    <aside aria-labelledby="takeaways-heading" className="rounded-xl border border-accent/25 bg-accent-soft px-5 py-5 sm:px-6">
      <h2 id="takeaways-heading" className="font-mono text-xs tracking-[0.08em] text-accent-strong uppercase">
        Key takeaways
      </h2>
      <ul className="mt-3 space-y-2 text-[1rem] leading-relaxed">
        {items.map((item) => (
          <li key={item} className="flex gap-3">
            <span aria-hidden className="mt-[0.6875rem] size-1.5 shrink-0 rounded-full bg-accent" />
            {item}
          </li>
        ))}
      </ul>
    </aside>
  );
}

function Tags({ tags }: { tags: string[] }) {
  if (tags.length === 0) return null;
  return (
    <div className="mt-12 flex flex-wrap items-center gap-2">
      <h2 className="mr-1 text-sm text-fg-muted">Tagged</h2>
      <ul className="flex flex-wrap gap-2">
        {tags.map((tag) => (
          <li key={tag}>
            <Link
              href={blogHref.tag(tag)}
              className="inline-flex min-h-8 items-center rounded-full border border-line px-3 text-[0.8125rem] text-fg-muted transition-colors hover:border-line-strong hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:min-h-11"
            >
              {tag}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The open-the-viewer card under the contents, while they stay in view. */
function RailCta() {
  return (
    <div className="mt-8 rounded-xl border border-line bg-panel p-5">
      <p className="font-semibold">View your scan now</p>
      <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">CT and MRI DICOM files, in your browser. Nothing is uploaded.</p>
      <OpenAppLink size="md" className="mt-4 w-full" />
    </div>
  );
}

/**
 * An article: the heading and cover, then the body beside its contents
 * (above it, folded, on narrower screens), who wrote it, the disclaimer, and
 * what to read next.
 */
export function ArticleView({ article }: { article: BlogArticle }) {
  return (
    <>
      {article.seo.jsonLd.map((data, i) => (
        <JsonLd key={i} data={data} />
      ))}
      <article className={cn(COLUMN, 'pt-6 sm:pt-10')}>
        <div className="mx-auto max-w-[66rem]">
          <Breadcrumbs crumbs={article.seo.breadcrumbs} />
          <header className="mt-6 max-w-[48rem] sm:mt-8">
            {article.category && (
              <Link
                href={blogHref.category(article.category.slug)}
                className="inline-flex min-h-8 items-center rounded-full border border-accent/40 bg-accent-soft px-3 text-[0.8125rem] font-medium text-accent-strong transition-colors hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                {article.category.name}
              </Link>
            )}
            <h1 className="mt-4 text-[clamp(2rem,4.4vw,3.125rem)] leading-[1.1] font-semibold tracking-[-0.03em] text-balance">
              {article.title}
            </h1>
            {article.excerpt && (
              <p className="mt-4 text-[1.0625rem] leading-relaxed text-pretty text-fg-muted sm:text-lg sm:leading-relaxed">{article.excerpt}</p>
            )}
            <Byline article={article} />
          </header>

          <div className="relative mt-8 aspect-video overflow-hidden rounded-xl border border-line bg-panel sm:mt-10">
            <BlogImage
              src={article.image}
              alt={article.imageAlt}
              fill
              preload
              sizes="(min-width: 72rem) 66rem, calc(100vw - 2.5rem)"
              className="object-cover"
            />
          </div>

          <div className="mt-10 grid gap-x-14 sm:mt-12 lg:grid-cols-[minmax(0,1fr)_15rem] xl:grid-cols-[minmax(0,1fr)_16rem]">
            <div className="max-w-[45rem] min-w-0">
              <KeyTakeaways items={article.keyTakeaways} />
              <TableOfContentsBox toc={article.toc} className="mt-6 lg:hidden" />
              <ArticleBody blocks={article.content} className="mt-10" />
              <Tags tags={article.tags} />

              <div className="mt-8 flex items-center gap-4 rounded-xl border border-line bg-panel p-5">
                <Avatar name={article.author} className="size-12 text-lg" />
                <div>
                  <p className="text-xs text-fg-muted">Written by</p>
                  <p className="mt-0.5 font-semibold">{article.author}</p>
                  {article.authorRole && <p className="text-sm text-fg-muted">{article.authorRole}</p>}
                </div>
              </div>

              {article.disclaimer && (
                <p className="mt-6 flex gap-3 text-sm leading-relaxed text-fg-muted">
                  <Info aria-hidden className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
                  {article.disclaimer}
                </p>
              )}
            </div>

            <aside className="hidden lg:block">
              {/* Under the header as the article scrolls past. */}
              <div className="sticky top-24 max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain pb-6">
                <TableOfContents toc={article.toc} />
                <RailCta />
              </div>
            </aside>
          </div>
        </div>
      </article>

      {article.related.length > 0 && (
        <section aria-labelledby="related-heading" className="mt-16 border-t border-line bg-panel py-12 sm:mt-20 sm:py-16">
          <div className={COLUMN}>
            <h2 id="related-heading" className="text-[clamp(1.5rem,2.6vw,2rem)] leading-[1.15] font-semibold tracking-[-0.025em]">
              Keep reading
            </h2>
            <div className="mt-8 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
              {article.related.map((post) => (
                <BlogCard key={post.slug} post={post} />
              ))}
            </div>
          </div>
        </section>
      )}
    </>
  );
}
