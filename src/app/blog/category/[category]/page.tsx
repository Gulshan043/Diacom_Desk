import type { Metadata } from 'next';
import { CategoryListing, categoryMetadata } from '@/components/blog/listings';
import { listCategories } from '@/lib/blog/api';

export const revalidate = 60;

/** The categories there are when the site is built; one added later is made on its first visit. */
export async function generateStaticParams() {
  return (await listCategories()).map(({ slug }) => ({ category: slug }));
}

type Props = { params: Promise<{ category: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return categoryMetadata((await params).category, 1);
}

export default async function BlogCategoryPage({ params }: Props) {
  return <CategoryListing slug={(await params).category} page={1} />;
}
