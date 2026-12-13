import { SITE_URL } from '@/lib/site';
import { BLOG_API_URL, BLOG_UPLOADS_PATH } from './config';

/** Where the blog lives on this site. The Blog CMS's BLOG_PATH must say the same. */
export const BLOG_PATH = '/blog';

/** Page 1 of a list is its own address; later pages add /page/<n>. */
export function listHref(base: string, page = 1): string {
  return page > 1 ? `${base}/page/${page}` : base;
}

export const blogHref = {
  home: (page = 1) => listHref(BLOG_PATH, page),
  category: (slug: string, page = 1) => listHref(`${BLOG_PATH}/category/${encodeURIComponent(slug)}`, page),
  tag: (tag: string) => `${BLOG_PATH}/tag/${encodeURIComponent(tag)}`,
  article: (slug: string) => `${BLOG_PATH}/${encodeURIComponent(slug)}`,
  search: (query: string, page = 1) => {
    const params = new URLSearchParams({ q: query });
    if (page > 1) params.set('page', String(page));
    return `${BLOG_PATH}/search?${params}`;
  },
};

/**
 * A page number as an address gives it: 2 and up, written plainly. Anything
 * else (1, which is the list's own address, "02", "2.5", "x") is null.
 */
export function parsePage(value: string | undefined): number | null {
  if (!value || !/^[1-9]\d{0,5}$/.test(value)) return null;
  const page = Number(value);
  return page >= 2 ? page : null;
}

/**
 * An address the API wrote on this site's public domain, as a path, so the
 * link stays on whichever deployment the page is served from. Other
 * addresses are kept as they are.
 */
export function sitePath(url: string): string {
  const site = new URL(SITE_URL);
  try {
    const parsed = new URL(url, site);
    return parsed.origin === site.origin ? `${parsed.pathname}${parsed.search}${parsed.hash}` : url;
  } catch {
    return url;
  }
}

/**
 * A blog picture's address as the image optimizer may fetch it, or null: a
 * file of this site (no query, which Next.js would refuse), or an upload on
 * the blog's API (next.config.ts allows that one place).
 */
export function blogImageSrc(src: string | undefined): string | null {
  const value = src?.trim();
  if (!value) return null;
  if (value.startsWith('/')) return value.startsWith('//') || value.includes('?') ? null : value;
  try {
    const url = new URL(value);
    const api = new URL(BLOG_API_URL);
    return url.origin === api.origin && url.pathname.startsWith(BLOG_UPLOADS_PATH) && !url.search ? value : null;
  } catch {
    return null;
  }
}

/**
 * A link target safe to put in href: a path on this site, or an http(s) or
 * mailto address. The API checks the links it stores; this checks again, as
 * a javascript: address would run as soon as it was clicked.
 */
export function safeHref(value: string | undefined): string | null {
  const href = value?.trim();
  if (!href) return null;
  if (href.startsWith('/')) return href.startsWith('//') ? null : href;
  if (href.startsWith('#')) return href;
  try {
    return ['http:', 'https:', 'mailto:'].includes(new URL(href).protocol) ? href : null;
  } catch {
    return null;
  }
}
