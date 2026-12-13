import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

/**
 * /robots.txt. The viewer's page (/app) is left open: crawlers must read it to see that it is not to be listed.
 * The blog's posts are in a sitemap of their own, which its API keeps (passed on at /blog/sitemap.xml).
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: '/api/' },
    sitemap: [`${SITE_URL}/sitemap.xml`, `${SITE_URL}/blog/sitemap.xml`],
  };
}
