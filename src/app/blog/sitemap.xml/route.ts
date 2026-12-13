import { BLOG_API_URL } from '@/lib/blog/config';

/**
 * The blog's sitemap, as its API (the Blog CMS) writes it, served from a copy
 * kept here: the API's host sleeps when idle and takes up to a minute to wake,
 * longer than a search engine waits for a sitemap. The copy is read again in
 * the background once it is ten minutes old; a read that fails leaves the last
 * copy in place.
 */
export const revalidate = 600;

/**
 * While the site is being built, an API that cannot be reached leaves the
 * sitemap empty until the first read after going live (as the blog's pages,
 * lib/blog/api.ts), rather than failing the whole build.
 */
const BUILDING = process.env.NEXT_PHASE === 'phase-production-build';

const EMPTY_SITEMAP =
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>\n';

export async function GET(): Promise<Response> {
  let xml: string;
  try {
    const response = await fetch(`${BLOG_API_URL}/sitemap.xml`, { headers: { accept: 'application/xml' } });
    if (!response.ok) throw new Error(`The blog API answered ${response.status} for /sitemap.xml`);
    xml = await response.text();
  } catch (error) {
    if (!BUILDING) throw error;
    console.warn(`[blog] ${error instanceof Error ? error.message : String(error)}; sitemap built empty.`);
    xml = EMPTY_SITEMAP;
  }
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
