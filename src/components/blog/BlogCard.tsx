import Link from 'next/link';
import { cn } from '@/lib/cn';
import { blogHref } from '@/lib/blog/paths';
import type { BlogSummary } from '@/lib/blog/types';
import { BlogImage } from './BlogImage';

/** When it was published, and how long it takes to read. */
export function PostMeta({ post, className }: { post: BlogSummary; className?: string }) {
  return (
    <p className={cn('text-sm text-fg-muted', className)}>
      <time dateTime={post.publishDateIso}>{post.publishDate}</time>
      {post.readTime && (
        <>
          <span aria-hidden className="mx-2 text-fg-faint">
            ·
          </span>
          {post.readTime}
        </>
      )}
    </p>
  );
}

/**
 * A post in a list: its picture, category, title, excerpt and date. The
 * whole card is the link (the title's, stretched over it), so it is one stop
 * for the keyboard and one name for screen readers.
 */
export function BlogCard({
  post,
  feature = false,
  headingLevel = 3,
  preload = false,
}: {
  post: BlogSummary;
  /** Larger, picture beside the words on wide screens: for featured posts. */
  feature?: boolean;
  headingLevel?: 2 | 3;
  /** For the first picture on the page, the one that decides how fast it looks loaded. */
  preload?: boolean;
}) {
  const Heading = `h${headingLevel}` as const;
  return (
    <article
      className={cn(
        'group relative flex flex-col',
        feature && 'md:grid md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] md:items-center md:gap-x-10',
      )}
    >
      <div className="relative aspect-video overflow-hidden rounded-lg border border-line bg-panel">
        {/* The title names the link; the picture adds nothing a screen reader needs. */}
        <BlogImage
          src={post.image}
          alt=""
          fill
          preload={preload}
          sizes={feature ? '(min-width: 64rem) 40rem, (min-width: 48rem) 52vw, 100vw' : '(min-width: 64rem) 26rem, (min-width: 40rem) 50vw, 100vw'}
          className="object-cover transition-transform duration-300 group-hover:scale-[1.02] motion-reduce:transition-none"
        />
      </div>
      <div className={cn('mt-4', feature && 'md:mt-0')}>
        {post.category && (
          <p className="font-mono text-xs tracking-[0.08em] text-accent uppercase">{post.category.name}</p>
        )}
        <Heading
          className={cn(
            'mt-2 font-semibold tracking-[-0.015em] text-balance',
            feature ? 'text-[clamp(1.375rem,2.4vw,1.875rem)] leading-[1.2]' : 'text-lg leading-snug',
          )}
        >
          <Link
            href={blogHref.article(post.slug)}
            className="rounded-sm transition-colors group-hover:text-accent-strong after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-4 focus-visible:after:outline-accent"
          >
            {post.title}
          </Link>
        </Heading>
        <p
          className={cn(
            'mt-2 leading-relaxed text-pretty text-fg-muted',
            feature ? 'text-[1.0625rem] md:line-clamp-4' : 'line-clamp-3 text-[0.9375rem]',
          )}
        >
          {post.excerpt}
        </p>
        <PostMeta post={post} className="mt-3" />
      </div>
    </article>
  );
}
