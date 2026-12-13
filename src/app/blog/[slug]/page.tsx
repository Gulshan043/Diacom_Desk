import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { ArticleView } from '@/components/blog/ArticleView';
import { getArticle, listSlugs } from '@/lib/blog/api';
import { blogHref } from '@/lib/blog/paths';

export const revalidate = 60;

/** The articles published when the site is built; later ones are made on their first visit. */
export async function generateStaticParams() {
  return (await listSlugs()).map((slug) => ({ slug }));
}

type Props = { params: Promise<{ slug: string }> };

/** Everything search engines and link previews read comes from the article's own SEO fields. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = await getArticle((await params).slug);
  if (!article) return {};
  const { seo } = article;
  const og = seo.openGraph;
  return {
    title: { absolute: seo.title },
    description: seo.description,
    alternates: { canonical: seo.canonical },
    robots: seo.robots,
    authors: [{ name: article.author }],
    openGraph: {
      type: 'article',
      siteName: og.siteName,
      locale: 'en_GB',
      url: og.url,
      title: og.title,
      description: og.description,
      images: og.image ? [{ url: og.image, alt: og.imageAlt }] : undefined,
      publishedTime: og.publishedTime,
      modifiedTime: og.modifiedTime,
      section: og.section,
      tags: og.tags,
    },
    twitter: { card: 'summary_large_image', title: og.title, description: og.description, images: og.image ? [og.image] : undefined },
  };
}

export default async function BlogArticlePage({ params }: Props) {
  const { slug } = await params;
  const article = await getArticle(slug);
  if (!article) notFound();
  // An address the post had before: the API sent it under its new one, and so does this page, for good.
  if (article.slug !== slug) permanentRedirect(blogHref.article(article.slug));
  return <ArticleView article={article} />;
}
