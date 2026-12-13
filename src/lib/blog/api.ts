import { BLOG_API_URL } from './config';
import type { BlogArticle, BlogCategory, BlogPage } from './types';

/*
 * The blog's posts, read from its API on the server only: browsers never call
 * it, so the Content Security Policy's connect-src 'self' still holds.
 */

/** Seconds a page keeps what it read before reading it again (the API caches as long). */
export const BLOG_REVALIDATE = 60;

/** Cards on a page of the blog. */
export const PAGE_SIZE = 12;

/**
 * While the site is being built, an API that cannot be reached leaves the
 * blog empty, and the pages fill in within a minute of going live, rather
 * than failing the whole build. At any other time the error stands, so a page
 * already made keeps showing until the API answers again.
 */
const BUILDING = process.env.NEXT_PHASE === 'phase-production-build';

async function read<T>(path: string): Promise<T | null> {
  const response = await fetch(`${BLOG_API_URL}${path}`, {
    headers: { accept: 'application/json' },
    next: { revalidate: BLOG_REVALIDATE },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`The blog API answered ${response.status} for ${path}`);
  return (await response.json()) as T;
}

async function readOr<T>(path: string, whileBuilding: T): Promise<T | null> {
  try {
    return await read<T>(path);
  } catch (error) {
    if (!BUILDING) throw error;
    console.warn(`[blog] ${error instanceof Error ? error.message : String(error)}; built without it.`);
    return whileBuilding;
  }
}

const EMPTY_PAGE: BlogPage = { items: [], page: 1, limit: PAGE_SIZE, total: 0, totalPages: 1 };

export interface ListOptions {
  page?: number;
  limit?: number;
  category?: string;
  tag?: string;
  search?: string;
  featured?: boolean;
}

/** Published posts, newest first. */
export async function listPosts({ page = 1, limit = PAGE_SIZE, category, tag, search, featured }: ListOptions = {}) {
  const query = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (category) query.set('category', category);
  if (tag) query.set('tag', tag);
  if (search) query.set('search', search);
  if (featured) query.set('featured', 'true');
  return (await readOr<BlogPage>(`/blogs?${query}`, EMPTY_PAGE)) ?? EMPTY_PAGE;
}

export async function listCategories(): Promise<BlogCategory[]> {
  return (await readOr<BlogCategory[]>('/categories', [])) ?? [];
}

/**
 * One article, or null if there is none. A post whose slug has changed
 * arrives under its new slug (fetch follows the API's 301).
 */
export async function getArticle(slug: string): Promise<BlogArticle | null> {
  return read<BlogArticle>(`/blogs/${encodeURIComponent(slug)}`);
}

/** Every published post's slug, for building the articles ahead of their first visit. */
export async function listSlugs(): Promise<string[]> {
  const first = await listPosts({ limit: 100 });
  const rest = await Promise.all(
    Array.from({ length: first.totalPages - 1 }, (_, i) => listPosts({ page: i + 2, limit: 100 })),
  );
  return [first, ...rest].flatMap(({ items }) => items.map(({ slug }) => slug));
}
