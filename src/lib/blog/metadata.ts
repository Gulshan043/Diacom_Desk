import type { Metadata } from 'next';
import { SITE_NAME } from '@/lib/site';

/**
 * The site's sharing image (app/opengraph-image.png, described in
 * opengraph-image.alt.txt). A page that sets openGraph loses the one it
 * would inherit, so the lists name it again.
 */
const SITE_IMAGE = {
  url: '/opengraph-image.png',
  width: 1200,
  height: 630,
  alt: 'DICOM Desk: a dark image viewer showing a synthetic chest CT, beside a white radiology report.',
};

/**
 * What a blog list (home, category, tag, search) tells search engines and
 * link previews. `index: false` keeps it out of results but lets its links be
 * followed, for thin pages: tags, searches, empty categories.
 */
export function listMetadata({
  title,
  description,
  path,
  index = true,
}: {
  title: string;
  description: string;
  path: string;
  index?: boolean;
}): Metadata {
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    robots: { index, follow: true },
    openGraph: { type: 'website', url: path, siteName: SITE_NAME, locale: 'en_GB', title, description, images: [SITE_IMAGE] },
    twitter: { card: 'summary_large_image', title, description, images: [SITE_IMAGE] },
  };
}
