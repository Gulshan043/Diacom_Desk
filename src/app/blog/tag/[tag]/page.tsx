import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BlogListing } from '@/components/blog/BlogListing';
import { listCategories, listPosts } from '@/lib/blog/api';
import { listMetadata } from '@/lib/blog/metadata';
import { blogHref } from '@/lib/blog/paths';

export const revalidate = 60;

/** Made on their first visit. */
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ tag: string }> };

/** Tags are lowercase, as the API stores them. */
async function tagOf(params: Props['params']) {
  return (await params).tag.trim().toLowerCase();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tag = await tagOf(params);
  return listMetadata({
    title: `Articles tagged “${tag}” | DICOM Desk Blog`,
    description: `DICOM Desk guides about ${tag}.`,
    path: blogHref.tag(tag),
    // A tag's page is a thin list: followed, not listed.
    index: false,
  });
}

/** Every post with one tag, on one page: tags are narrow. */
export default async function BlogTagPage({ params }: Props) {
  const tag = await tagOf(params);
  const [posts, categories] = await Promise.all([listPosts({ tag, limit: 100 }), listCategories()]);
  if (posts.total === 0) notFound();
  return (
    <BlogListing
      eyebrow="Tag"
      title={`Articles tagged “${tag}”`}
      categories={categories}
      posts={{ ...posts, totalPages: 1 }}
      listTitle={`${posts.total} ${posts.total === 1 ? 'article' : 'articles'}`}
      hrefFor={() => blogHref.tag(tag)}
      empty={<Link href={blogHref.home()}>See the latest articles.</Link>}
    />
  );
}
