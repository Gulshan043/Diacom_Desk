import type { Metadata } from 'next';
import Link from 'next/link';
import { BlogListing } from '@/components/blog/BlogListing';
import { listCategories, listPosts } from '@/lib/blog/api';
import { listMetadata } from '@/lib/blog/metadata';
import { BLOG_PATH, blogHref, parsePage } from '@/lib/blog/paths';

type Props = { searchParams: Promise<{ q?: string | string[]; page?: string | string[] }> };

/** What was searched for, and which page of the results: the first of each, if the address repeats them. */
async function read(searchParams: Props['searchParams']) {
  const { q, page } = await searchParams;
  const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);
  return { query: (first(q) ?? '').trim().slice(0, 200), page: parsePage(first(page)) ?? 1 };
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { query } = await read(searchParams);
  return listMetadata({
    title: query ? `“${query}”: search results | DICOM Desk Blog` : 'Search | DICOM Desk Blog',
    description: 'Search the DICOM Desk guides.',
    path: `${BLOG_PATH}/search`,
    // Results are made for one visitor, not for listing.
    index: false,
  });
}

/** Search results: made for each search, as there is no telling what will be asked. */
export default async function BlogSearchPage({ searchParams }: Props) {
  const { query, page } = await read(searchParams);
  const [posts, categories] = await Promise.all([
    query ? listPosts({ search: query, page }) : null,
    listCategories(),
  ]);
  const found = posts?.total ?? 0;
  return (
    <BlogListing
      eyebrow="Search"
      title={query ? `Results for “${query}”` : 'Search the blog'}
      categories={categories}
      query={query}
      posts={posts ?? { items: [], page: 1, limit: 0, total: 0, totalPages: 1 }}
      listTitle={query ? `${found} ${found === 1 ? 'result' : 'results'}` : 'Results'}
      hrefFor={(n) => blogHref.search(query, n)}
      empty={
        query ? (
          <>
            Nothing matches “{query}”. Try fewer or simpler words, or{' '}
            <Link href={blogHref.home()} className="text-accent-strong underline underline-offset-4">
              browse the latest articles
            </Link>
            .
          </>
        ) : (
          'Type a word or two above, such as “CD”, “MRI” or “window”.'
        )
      }
    />
  );
}
