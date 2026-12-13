import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { listCategories, listPosts } from '@/lib/blog/api';
import { listMetadata } from '@/lib/blog/metadata';
import { blogHref } from '@/lib/blog/paths';
import { BlogListing } from './BlogListing';

/*
 * The blog's home and category lists, page 1 and the pages after it. The
 * routes under app/blog only read their address and call these.
 */

const HOME_TITLE = 'Guides to opening, viewing and understanding medical scans';
const HOME_DESCRIPTION =
  'DICOM files, hospital scan CDs, CT and MRI, explained in plain language, with step-by-step help for viewing your images in the browser.';

export function homeMetadata(page: number): Metadata {
  return listMetadata({
    title: page > 1 ? `DICOM Desk Blog, page ${page}` : 'DICOM Desk Blog: Guides to DICOM Files, CT and MRI',
    description: HOME_DESCRIPTION,
    path: blogHref.home(page),
  });
}

export async function HomeListing({ page }: { page: number }) {
  const [posts, featured, categories] = await Promise.all([
    listPosts({ page }),
    // Featured posts lead the first page only.
    page === 1 ? listPosts({ featured: true, limit: 2 }) : null,
    listCategories(),
  ]);
  if (page > posts.totalPages) notFound();
  return (
    <BlogListing
      eyebrow={page > 1 ? `DICOM Desk Blog · Page ${page}` : 'DICOM Desk Blog'}
      title={HOME_TITLE}
      description={page === 1 ? HOME_DESCRIPTION : undefined}
      categories={categories}
      featured={featured?.items}
      posts={posts}
      listTitle={page > 1 ? `Page ${page} of ${posts.totalPages}` : 'Latest articles'}
      hrefFor={blogHref.home}
      empty="No articles yet. The first guides are on their way."
    />
  );
}

async function findCategory(slug: string) {
  const categories = await listCategories();
  return { categories, category: categories.find((category) => category.slug === slug) };
}

export async function categoryMetadata(slug: string, page: number): Promise<Metadata> {
  const { category } = await findCategory(slug);
  if (!category) return {};
  return listMetadata({
    title: `${category.name}${page > 1 ? `, page ${page}` : ''} | DICOM Desk Blog`,
    description: category.description,
    path: blogHref.category(slug, page),
    // A category with nothing in it yet has nothing to list.
    index: category.count > 0,
  });
}

export async function CategoryListing({ slug, page }: { slug: string; page: number }) {
  const [{ categories, category }, posts] = await Promise.all([findCategory(slug), listPosts({ category: slug, page })]);
  if (!category || page > posts.totalPages) notFound();
  return (
    <BlogListing
      eyebrow={page > 1 ? `Category · Page ${page}` : 'Category'}
      title={category.name}
      description={category.description}
      categories={categories}
      category={slug}
      posts={posts}
      listTitle={`${posts.total} ${posts.total === 1 ? 'article' : 'articles'}`}
      hrefFor={(n) => blogHref.category(slug, n)}
      empty={
        <>
          Nothing in this category yet.{' '}
          <Link href={blogHref.home()} className="text-accent-strong underline underline-offset-4">
            See the latest articles
          </Link>{' '}
          meanwhile.
        </>
      }
    />
  );
}
