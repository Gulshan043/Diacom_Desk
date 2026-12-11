import { expect, test } from '@playwright/test';

const SITE_URL = 'https://www.mydiacom.online';

/** Phones, upright and sideways, tablets, laptops, and monitors up to 4K. */
const SCREENS = [
  [280, 653],
  [320, 568],
  [360, 640],
  [390, 844],
  [667, 375],
  [844, 390],
  [768, 1024],
  [820, 1180],
  [1024, 768],
  [1280, 600],
  [1280, 720],
  [1366, 768],
  [1478, 687],
  [1536, 695],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
] as const;

test.describe('Landing page', () => {
  test('says what DICOM Desk is, and opens the viewer', async ({ page, baseURL }) => {
    const origin = new URL(baseURL!).origin;
    const elsewhere: string[] = [];
    page.on('request', (request) => {
      const url = new URL(request.url());
      if (/^https?:$/.test(url.protocol) && url.origin !== origin) elsewhere.push(request.url());
    });
    const problems: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error' || /Content Security Policy|Refused to/i.test(message.text())) {
        problems.push(message.text());
      }
    });

    await page.goto('/', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      /Read the study\.\s*Write the report\.\s*Stay in one workspace\./,
    );
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(
      page.getByRole('contentinfo').getByText('DICOM Desk is not a certified medical device and is not intended for diagnosis.'),
    ).toBeVisible();
    // Nothing from other sites, and nothing the page's policy blocks.
    expect(elsewhere).toEqual([]);
    expect(problems).toEqual([]);

    // Every way in leads to the viewer.
    const links = page.getByRole('link', { name: 'Open DICOM Desk' });
    for (const link of await links.all()) await expect(link).toHaveAttribute('href', '/app');
    await page.getByRole('main').getByRole('link', { name: 'Open DICOM Desk' }).first().click();
    await expect(page).toHaveURL('/app');
    await expect(page.getByRole('button', { name: /^Imaging engine: (GPU|CPU)/ })).toBeVisible();
  });

  test('scrolls, while the viewer still fills the window', async ({ page }) => {
    await page.goto('/');
    await page.mouse.move(400, 500);
    await page.mouse.wheel(0, 800);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(400);

    await page.goto('/app');
    await expect(page.getByRole('heading', { name: 'Study list' })).toBeVisible();
    expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('hidden');
    await page.mouse.move(400, 500);
    await page.mouse.wheel(0, 800);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('fits every screen', async ({ page }) => {
    await page.goto('/');
    const heading = page.getByRole('heading', { level: 1 });
    for (const [width, height] of SCREENS) {
      await page.setViewportSize({ width, height });
      const at = `at ${width}×${height}`;
      expect(await page.evaluate(() => document.documentElement.scrollWidth), at).toBe(width);
      // A line a sentence, and the way in without scrolling.
      const lines = await heading.evaluate((h1) =>
        [...h1.lastElementChild!.children].map((line) => Math.round(line.getBoundingClientRect().height / parseFloat(getComputedStyle(line).lineHeight))),
      );
      expect(lines, at).toEqual([1, 1, 1]);
      await expect(page.getByRole('main').getByRole('link', { name: 'Open DICOM Desk' }).first(), at).toBeInViewport();
      // From tablets up, each section whole under the header; on phones they are longer than the screen.
      if (width < 768 || height < 600) continue;
      const room = height - (await page.getByRole('banner').evaluate((header) => header.getBoundingClientRect().height));
      for (const id of ['viewer', 'reporting', 'templates', 'faq']) {
        const section = await page.locator(`#${id}`).evaluate((element) => element.getBoundingClientRect().height);
        expect(section, `#${id} ${at}`).toBeLessThanOrEqual(room);
      }
    }
  });

  test('every section link leads to a section', async ({ page }) => {
    await page.goto('/');
    const targets = await page.locator('a[href^="#"]').evaluateAll((links) => links.map((a) => a.getAttribute('href')!));
    expect(targets.length).toBeGreaterThan(0);
    for (const target of new Set(targets)) await expect(page.locator(target), target).toHaveCount(1);
  });

  test('has a menu on phones that closes on Escape and after a choice', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'networkidle' });
    const menu = page.locator('#landing-menu');
    await expect(menu).toBeHidden();

    await page.getByRole('button', { name: 'Open menu' }).click();
    await expect(menu).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(page.getByRole('button', { name: 'Open menu' })).toBeFocused();

    await page.keyboard.press('Enter');
    await menu.getByRole('link', { name: 'Reporting' }).click();
    await expect(menu).toBeHidden();
    await expect(page).toHaveURL('/#reporting');
    await expect(page.getByRole('heading', { name: 'Write the report beside the images.' })).toBeInViewport();
  });

  test('answers questions from the keyboard', async ({ page }) => {
    await page.goto('/');
    const answer = page.getByText('It is free, and viewing is available without an account.');
    await expect(answer).toBeHidden();
    await page.locator('summary', { hasText: 'Is DICOM Desk free, and do I need an account?' }).focus();
    await page.keyboard.press('Enter');
    await expect(answer).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(answer).toBeHidden();
  });

  test('tells search engines what to list', async ({ page, request }) => {
    await page.goto('/');
    await expect(page).toHaveTitle('Free Online DICOM Viewer with Reporting | DICOM Desk');
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', SITE_URL);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'index, follow');
    await expect(page.locator('meta[property="og:image"]')).toHaveAttribute('content', new RegExp(`^${SITE_URL}/`));
    const description = await page.locator('meta[name="description"]').getAttribute('content');
    expect(description!.length).toBeLessThanOrEqual(160);

    // What it tells them about the page's questions, the page says.
    const data = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
    const questions = data['@graph'].find((item: { '@type': string }) => item['@type'] === 'FAQPage').mainEntity;
    const shown = await page.locator('summary').allInnerTexts();
    expect(questions.map((question: { name: string }) => question.name)).toEqual(shown.map((text) => text.trim()));

    expect(await (await request.get('/robots.txt')).text()).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`);
    expect(await (await request.get('/sitemap.xml')).text()).toContain(`<loc>${SITE_URL}/</loc>`);

    // The viewer, empty until someone opens a study, is not for listing.
    await page.goto('/app');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow');
  });

  test('keeps still when asked to', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior)).toBe('auto');
  });
});
