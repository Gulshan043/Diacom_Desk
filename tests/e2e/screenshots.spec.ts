import { expect, test, type Page } from '@playwright/test';
import {
  SAMPLE_DATA,
  chooseFiles,
  dragOnViewport,
  expectSeriesShown,
  openApp,
  openStudyRow,
  overlay,
  seriesButton,
  viewportPoint,
} from './helpers';

/**
 * Captures the README screenshots into docs/screenshots, and the picture that
 * links to the site are shared with (npm run screenshots). Only synthetic
 * data is shown.
 */
const OUT = 'docs/screenshots';

async function settle(page: Page) {
  // Let thumbnails, overlays and the last render land.
  await page.waitForTimeout(800);
}

async function openSeries(page: Page, patient: string, series: RegExp) {
  await openStudyRow(page, patient);
  await page.getByRole('button', { name: series }).click();
}

test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });

test('empty study list with the upload options', async ({ page }) => {
  await openApp(page);
  await expect(page.getByRole('heading', { name: 'Study list' })).toBeVisible();
  await settle(page);
  await page.screenshot({ path: `${OUT}/study-list-start.png` });
});

test('study list after uploading a folder', async ({ page }) => {
  await openApp(page);
  await chooseFiles(page, SAMPLE_DATA, { folder: true });
  await expect(page.getByText('3 studies')).toBeVisible();
  await settle(page);
  await page.screenshot({ path: `${OUT}/study-list.png` });
});

test('viewer with measurements', async ({ page }) => {
  await openApp(page);
  await chooseFiles(page, SAMPLE_DATA, { folder: true });
  await openSeries(page, 'PHANTOM, ALPHA', seriesButton('Axial 2.5 mm'));
  await expectSeriesShown(page, 'Axial 2.5 mm');
  for (let i = 0; i < 24; i++) await page.keyboard.press('ArrowDown');
  await expect(overlay(page)).toContainText('Loc 60 mm');

  // Show the measurements list too.
  await page.getByRole('button', { name: 'Show metadata panel' }).click();
  await page.keyboard.press('l');
  await dragOnViewport(page, { dx: -150, dy: -175 }, { dx: 150, dy: -175 });
  await page.keyboard.press('a');
  await dragOnViewport(page, { dx: 200, dy: 160 }, { dx: 120, dy: 160 });
  const third = await viewportPoint(page, 120, 240);
  await page.mouse.click(third.x, third.y);
  await page.keyboard.press('e');
  await dragOnViewport(page, { dx: -145, dy: -20 }, { dx: -100, dy: 25 });
  // Back to the tool the viewer starts with.
  await page.keyboard.press('s');
  const away = await viewportPoint(page, 0, 300);
  await page.mouse.move(away.x, away.y);
  await settle(page);
  await page.screenshot({ path: `${OUT}/viewer-measurements.png` });
});

test('window/level, zoom and the MR phantom', async ({ page }) => {
  await openApp(page);
  await chooseFiles(page, SAMPLE_DATA, { folder: true });
  await openSeries(page, 'PHANTOM, BETA', seriesButton('T1 axial'));
  await expectSeriesShown(page, 'T1 axial');
  for (let i = 0; i < 8; i++) await page.keyboard.press('ArrowDown');
  await dragOnViewport(page, { dx: 0, dy: 0 }, { dx: 0, dy: 60 }, 'right');
  await page.keyboard.press('w');
  await dragOnViewport(page, { dx: 0, dy: 0 }, { dx: -70, dy: 30 });
  await settle(page);
  await page.screenshot({ path: `${OUT}/viewer-mr.png` });
});

test('MPR of the CT phantom', async ({ page }) => {
  await openApp(page);
  await chooseFiles(page, SAMPLE_DATA, { folder: true });
  await openSeries(page, 'PHANTOM, ALPHA', seriesButton('Axial 2.5 mm'));
  await expectSeriesShown(page, 'Axial 2.5 mm');
  await page.keyboard.press('m');
  await expect(page.getByTestId('mpr-counter-coronal')).toHaveText(/\/ 256 slices/, { timeout: 30_000 });
  // Crosshairs on the lung nodule's side, so the planes cut through the lungs.
  await page.keyboard.press('c');
  await page.waitForTimeout(450);
  const axial = (await page.getByTestId('mpr-viewport-axial').boundingBox())!;
  await page.mouse.click(axial.x + axial.width * 0.62, axial.y + axial.height * 0.45);
  await page.mouse.move(axial.x + axial.width * 0.5, axial.y + axial.height - 20);
  await settle(page);
  await page.screenshot({ path: `${OUT}/viewer-mpr.png` });
});

test('import report', async ({ page }) => {
  await openApp(page);
  await chooseFiles(page, SAMPLE_DATA, { folder: true });
  await page.getByRole('button', { name: 'View import report' }).click();
  const report = page.getByRole('dialog', { name: 'Import report' });
  await report.getByRole('tab', { name: /Not loaded/ }).click();
  await settle(page);
  await page.screenshot({ path: `${OUT}/import-report.png` });
});

test('small screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openApp(page);
  await chooseFiles(page, SAMPLE_DATA, { folder: true });
  await openStudyRow(page, 'PHANTOM, ALPHA');
  await page.getByRole('button', { name: 'Show series panel' }).click();
  await page.getByRole('button', { name: seriesButton('Axial 2.5 mm') }).click();
  await expectSeriesShown(page, 'Axial 2.5 mm');
  for (let i = 0; i < 24; i++) await page.keyboard.press('ArrowDown');
  await settle(page);
  await page.screenshot({ path: `${OUT}/small-screen.png` });
});

test('landing page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/', { waitUntil: 'networkidle' });
  await settle(page);
  await page.screenshot({ path: `${OUT}/landing.png` });
});

// The top of the landing page, without its links, at the size social networks show.
test('sharing image', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/', { waitUntil: 'networkidle' });
  await page.addStyleTag({
    content: `
      header { border: 0 !important; }
      header nav, #landing-menu, main ~ *, [data-landing] a[href="/app"], #overview figcaption, #overview ~ section { display: none !important; }
      #overview > div { min-height: 566px; padding-block: 0 48px; }
    `,
  });
  await settle(page);
  await page.screenshot({ path: 'src/app/opengraph-image.png' });
});
