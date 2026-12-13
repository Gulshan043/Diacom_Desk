import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { HomeListing, homeMetadata } from '@/components/blog/listings';
import { blogHref, parsePage } from '@/lib/blog/paths';

export const revalidate = 60;

/** Made on their first visit, then kept as /blog is. */
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ page: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = parsePage((await params).page);
  return page ? homeMetadata(page) : {};
}

export default async function BlogListPage({ params }: Props) {
  const value = (await params).page;
  if (value === '1') permanentRedirect(blogHref.home());
  const page = parsePage(value);
  if (!page) notFound();
  return <HomeListing page={page} />;
}
