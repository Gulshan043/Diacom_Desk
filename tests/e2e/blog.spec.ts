import { expect, type Page, test } from '@playwright/test';

const SITE_URL = 'https://www.mydiacom.online';

/**
 * The blog's pages are made from its live API (the Blog CMS) when the site is
 * built, so these tests do not assume which posts there are.
 */

/** Requests to other sites, and anything the console or the page's policy reports. */
function watch(page: Page, origin: string) {
  const elsewhere: string[] = [];
  const problems: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (/^https?:$/.test(url.protocol) && url.origin !== origin) elsewhere.push(request.url());
  });
  page.on('console', (message) => {
    if (message.type() === 'error' || /Content Security Policy|Refused to/i.test(message.text())) problems.push(message.text());
  });
  return { elsewhere, problems };
}

test.describe('Blog', () => {
  test('lists the posts in the site’s own header and footer', async ({ page, baseURL }) => {
    const { elsewhere, problems } = watch(page, new URL(baseURL!).origin);
    await page.goto('/blog', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${SITE_URL}/blog`);
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', new RegExp(`^${SITE_URL}/`));

    // The header says where you are, and its sections are on the landing page.
    const nav = page.getByRole('banner').getByRole('navigation', { name: 'Main' });
    await expect(nav.getByRole('link', { name: 'Blog' })).toHaveAttribute('aria-current', 'page');
    await expect(nav.getByRole('link', { name: 'Reporting' })).toHaveAttribute('href', '/#reporting');
    for (const link of await page.getByRole('link', { name: 'Open DICOM Desk' }).all()) await expect(link).toHaveAttribute('href', '/app');

    // Pictures come through this site's image optimizer: nothing from elsewhere, nothing the policy blocks.
    expect(elsewhere).toEqual([]);
    expect(problems).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(page.viewportSize()!.width);

    await nav.getByRole('link', { name: 'Reporting' }).click();
    await expect(page).toHaveURL('/#reporting');
  });

  test('opens an article with everything search engines read', async ({ page, baseURL }) => {
    await page.goto('/blog');
    const cards = page.getByRole('main').getByRole('article').getByRole('link');
    test.skip((await cards.count()) === 0, 'The blog has no posts yet.');

    const { elsewhere, problems } = watch(page, new URL(baseURL!).origin);
    const title = (await cards.first().textContent())!.trim();
    await cards.first().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await page.waitForLoadState('networkidle');
    const path = new URL(page.url()).pathname;
    expect(path).toMatch(/^\/blog\/[^/]+$/);

    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `${SITE_URL}${path}`);
    await expect(page.locator('meta[property="og:type"]')).toHaveAttribute('content', 'article');
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', /^https:\/\//);
    const types = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((scripts) => scripts.map((script) => JSON.parse(script.textContent!)['@type']));
    expect(types).toEqual(expect.arrayContaining(['BlogPosting', 'BreadcrumbList']));

    // Every entry of the contents leads to a heading of the article.
    const targets = await page.locator('nav[aria-labelledby="toc-heading"] a').evaluateAll((links) => links.map((a) => a.getAttribute('href')!));
    for (const target of targets) await expect(page.locator(target), target).toHaveCount(1);

    // The pictures in view have loaded (the others load as they are scrolled to).
    const broken = await page.locator('main img').evaluateAll((images) =>
      (images as HTMLImageElement[]).filter((image) => image.complete && image.naturalWidth === 0).map((image) => image.src),
    );
    expect(broken).toEqual([]);
    expect(elsewhere).toEqual([]);
    expect(problems).toEqual([]);
  });

  test('says so when a post is not there', async ({ page }) => {
    const response = await page.goto('/blog/no-such-post-anywhere');
    expect(response!.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('This page is not in the blog');
    await expect(page.getByRole('search')).toBeVisible();
  });

  test('searches without the page’s scripts', async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/blog');
    await page.getByRole('searchbox', { name: 'Search the blog' }).fill('zzzz-nothing-matches');
    await page.getByRole('button', { name: 'Search' }).click();
    await expect(page).toHaveURL('/blog/search?q=zzzz-nothing-matches');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Results for “zzzz-nothing-matches”');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow');
    await context.close();
  });

  test('lists its own sitemap for search engines', async ({ request }) => {
    expect(await (await request.get('/robots.txt')).text()).toContain(`Sitemap: ${SITE_URL}/blog/sitemap.xml`);
    const page1 = await request.get('/blog/page/1', { maxRedirects: 0 });
    expect(page1.status()).toBe(308);
    expect(page1.headers().location).toMatch(/\/blog$/);
  });
});
