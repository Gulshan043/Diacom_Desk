/**
 * The blog's public API (the Blog CMS, its /api/public routes). BLOG_API_URL
 * points elsewhere, such as a CMS running on this computer. next.config.ts
 * reads the same variable, with the same default, for the feeds it passes on
 * and the uploaded images it lets the image optimizer fetch.
 */
export const BLOG_API_URL = (process.env.BLOG_API_URL?.trim() || 'https://api.mydiacom.online/api/public').replace(
  /\/+$/,
  '',
);

/** Where the API serves the images uploaded to it. */
export const BLOG_UPLOADS_PATH = '/uploads/';
