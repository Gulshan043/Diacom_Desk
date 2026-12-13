import { BLOG_PATH } from '@/lib/blog/paths';

/** Where the viewer lives. */
export const APP_PATH = '/app';

/** The landing page's sections, as its header, mobile menu and footer list them. */
export const SECTION_LINKS = [
  { href: '#viewer', label: 'Viewer' },
  { href: '#reporting', label: 'Reporting' },
  { href: '#templates', label: 'Templates' },
  { href: '#faq', label: 'FAQ' },
] as const;

/** Which of the site's public pages a header or footer is on. */
export type PublicPage = 'landing' | 'blog';

/**
 * A link to one of the landing page's sections: on the landing page the
 * fragment alone (the browser scrolls there), elsewhere the page with it.
 */
export function sectionHref(href: string, page: PublicPage): string {
  return page === 'landing' ? href : `/${href}`;
}

/** The header's and phone menu's links: the sections, then the blog. `current` marks the page they are on. */
export function navLinks(page: PublicPage) {
  return [
    ...SECTION_LINKS.map(({ href, label }) => ({ href: sectionHref(href, page), label, current: false })),
    { href: BLOG_PATH, label: 'Blog', current: page === 'blog' },
  ];
}
