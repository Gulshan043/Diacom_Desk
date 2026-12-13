/**
 * What the blog's public API answers (the DICOM Desk Blog CMS, /api/public).
 * Fields named "HTML" are sanitized by the API to inline tags (strong, em, a,
 * code…) and may be rendered as HTML; every other string is plain text and
 * must be rendered as text, never as HTML.
 */

export interface BlogCategoryRef {
  slug: string;
  name: string;
}

export interface BlogCategory extends BlogCategoryRef {
  description: string;
  /** Visible posts in it. */
  count: number;
}

/** A post as cards show it. */
export interface BlogSummary {
  slug: string;
  title: string;
  excerpt: string;
  /** A path on this site (/assets/images/blog/…) or an absolute URL on the API (uploads). */
  image: string;
  imageAlt: string;
  category: BlogCategoryRef | null;
  featured: boolean;
  /** For display, such as "Dec 15, 2026". */
  publishDate: string;
  publishDateIso: string;
  updatedAtIso: string;
  readTime: string;
  author: string;
  authorRole: string;
  tags: string[];
}

export interface BlogPage {
  items: BlogSummary[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface FaqItem {
  question: string;
  /** HTML. */
  answer: string;
}

/** One block of an article's body. Which fields are set depends on `type`. */
export interface BlogBlock {
  type:
    | 'h2'
    | 'h3'
    | 'h4'
    | 'p'
    | 'highlight'
    | 'list'
    | 'ordered-list'
    | 'image'
    | 'image-text-section'
    | 'table'
    | 'faq'
    | 'code'
    | 'cta';
  /** HTML, except in code blocks, where it is the code as plain text. */
  text?: string;
  /** Headings: the id the table of contents links to. */
  anchor?: string;
  src?: string;
  alt?: string;
  imageHeight?: string;
  imagePosition?: 'left' | 'right' | 'center';
  /** HTML. */
  paragraphs?: string[];
  /** HTML. */
  paragraphs2?: string[];
  /** HTML. */
  listItems?: string[];
  /** HTML. */
  orderedListItems?: string[];
  noBullets?: boolean;
  compactSpacing?: boolean;
  tableHeaders?: string[];
  /** HTML. */
  tableRows?: string[][];
  items?: FaqItem[];
  language?: string;
  /** HTML. */
  description?: string;
  buttonLabel?: string;
  buttonUrl?: string;
}

export interface TocEntry {
  id: string;
  text: string;
  level: 2 | 3;
}

export interface BlogSeo {
  title: string;
  description: string;
  canonical: string;
  robots: string;
  openGraph: {
    siteName: string;
    title: string;
    description: string;
    url: string;
    image: string;
    imageAlt: string;
    publishedTime: string;
    modifiedTime: string;
    section?: string;
    tags: string[];
  };
  breadcrumbs: { name: string; url: string }[];
  jsonLd: object[];
}

export interface BlogArticle extends BlogSummary {
  content: BlogBlock[];
  toc: TocEntry[];
  keyTakeaways: string[];
  related: BlogSummary[];
  disclaimer: string;
  seo: BlogSeo;
}
