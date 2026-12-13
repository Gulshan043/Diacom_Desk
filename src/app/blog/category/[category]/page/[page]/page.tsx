import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { CategoryListing, categoryMetadata } from '@/components/blog/listings';
import { blogHref, parsePage } from '@/lib/blog/paths';

export const revalidate = 60;

/** Made on their first visit. */
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ category: string; page: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category, page } = await params;
  const number = parsePage(page);
  return number ? categoryMetadata(category, number) : {};
}

export default async function BlogCategoryListPage({ params }: Props) {
  const { category, page } = await params;
  if (page === '1') permanentRedirect(blogHref.category(category));
  const number = parsePage(page);
  if (!number) notFound();
  return <CategoryListing slug={category} page={number} />;
}
