import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

/** /sitemap.xml: the pages search engines should list. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE_URL}/` }];
}
