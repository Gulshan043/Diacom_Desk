import { expect, test, type Page } from '@playwright/test';
import {
  chooseFiles,
  dragOnViewport,
  expectSeriesShown,
  openApp,
  openStudyRow,
  overlay,
  sampleFiles,
  seriesButton,
  viewport,
} from './helpers';

/** The report's editable area (Syncfusion Rich Text Editor). */
const reportText = (page: Page) =>
  page.getByRole('complementary', { name: 'Report' }).locator('.e-content[contenteditable="true"]');

test.describe('Report editor', () => {
  // The editor must work under the production CSP and load nothing from other origins (its theme imports a web font).
  let problems: string[];
  test.beforeEach(async ({ page, baseURL }) => {
    problems = [];
    const origin = new URL(baseURL!).origin;
    page.on('console', (message) => {
      if (/Content Security Policy|Refused to/i.test(message.text())) problems.push(message.text());
    });
    page.on('request', (request) => {
      const url = request.url();
      if (/^https?:/.test(url) && new URL(url).origin !== origin) problems.push(`Request to another origin: ${url}`);
    });
  });
  test.afterEach(() => {
    expect(problems).toEqual([]);
  });

  test('opens beside the image with a report template, and takes text, measurements and key images', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openStudyRow(page, 'PHANTOM, ALPHA');
    await page.getByRole('button', { name: seriesButton('Axial 2.5 mm') }).click();
    await expectSeriesShown(page, 'Axial 2.5 mm');

    // Closed by default; the toolbar's Report button opens it.
    const panel = page.getByRole('complementary', { name: 'Report' });
    await expect(panel).toHaveCount(0);
    await page.getByRole('button', { name: 'Write report' }).click();
    await expect(page.getByRole('button', { name: 'Hide report' }).first()).toHaveAttribute('aria-pressed', 'true');

    // A template with the patient and exam.
    const text = reportText(page);
    await expect(text).toBeVisible({ timeout: 30_000 });
    await expect(text.locator('h2')).toHaveText('Radiology report');
    await expect(text.locator('table')).toContainText('PHANTOM, ALPHA');
    await expect(text.locator('table')).toContainText('CT');
    for (const section of ['Clinical history', 'Technique', 'Comparison', 'Findings', 'Impression']) {
      await expect(text.getByRole('heading', { name: section })).toBeVisible();
    }
    await expect(text).toContainText('Series: ');
    // Licensed: no trial or license banner from the editor's vendor.
    await expect(page.getByText(/syncfusion/i)).toHaveCount(0);

    // Typing goes into the report, not to the viewer's shortcuts ("l" is Length, "e" Ellipse).
    await text.locator('h3:text-is("Findings") + p').click();
    await page.keyboard.type('Lungs are clear. No effusion.');
    await expect(text).toContainText('Lungs are clear. No effusion.');
    await expect(page.getByRole('button', { name: /^Length measurement/ })).toHaveAttribute('aria-pressed', 'false');

    // Measurements drawn on the image are added where the caret is.
    await page.getByRole('button', { name: /^Length measurement/ }).click();
    await dragOnViewport(page, { dx: -80, dy: -60 }, { dx: 80, dy: -60 });
    await text.locator('h3:text-is("Findings") + p').click();
    await page.keyboard.press('End');
    await panel.getByRole('button', { name: 'Add measurements' }).click();
    // A list of its own after the findings paragraph, not inside it.
    await expect(
      text.locator(':scope > p:has-text("Lungs are clear") + p + ul > li', {
        hasText: /^Length: \d+\.\d mm — Axial 2\.5 mm, image \d+$/,
      }),
    ).toBeVisible();

    // The image on screen, as a key image with a caption, after the list (the caret is still in it).
    await panel.getByRole('button', { name: 'Add key image' }).click();
    await expect(text.locator('img[src^="data:image/jpeg"]')).toHaveCount(1);
    await expect(text).toContainText(/Key image: Axial 2\.5 mm, image \d+ of \d+/);
    await expect(text.locator('li img, li em, p p')).toHaveCount(0);

    await page.screenshot({ path: test.info().outputPath('report-editor.png') });

    // Hidden and shown again, the draft is still there.
    await page.getByRole('button', { name: 'Hide report' }).first().click();
    await expect(panel).toHaveCount(0);
    await page.getByRole('button', { name: 'Write report' }).click();
    await expect(text).toContainText('Lungs are clear. No effusion.');

    // One panel on the right at a time: the metadata panel replaces the report.
    await page.getByRole('button', { name: 'Show metadata panel' }).click();
    await expect(page.getByRole('complementary', { name: 'DICOM metadata' })).toBeVisible();
    await expect(panel).toHaveCount(0);

    // Back to the study list and into the study again: the draft is kept for the session.
    await page.getByRole('button', { name: 'Back to the study list' }).first().click();
    await openStudyRow(page, 'PHANTOM, ALPHA');
    await page.getByRole('button', { name: 'Write report' }).click();
    await expect(text).toContainText('Lungs are clear. No effusion.');
    await expect(text.locator('img[src^="data:image/jpeg"]')).toHaveCount(1);
  });

  test('is resized by dragging its edge or with the keyboard, and keeps its width', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openStudyRow(page, 'PHANTOM, ALPHA');
    await page.getByRole('button', { name: 'Write report' }).click();
    await expect(reportText(page)).toBeVisible({ timeout: 30_000 });

    const panel = page.getByRole('complementary', { name: 'Report' });
    const edge = page.getByRole('separator', { name: 'Report width' });
    const width = async () => Math.round((await panel.boundingBox())!.width);
    const imageWidth = async () => Math.round((await viewport(page).boundingBox())!.width);
    const dragEdge = async (dx: number) => {
      const box = (await edge.boundingBox())!;
      const y = box.y + box.height / 2;
      await page.mouse.move(box.x + box.width / 2, y);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + dx, y, { steps: 10 });
      await page.mouse.up();
    };

    await expect.poll(width).toBe(640);
    const imageBefore = await imageWidth();

    // Dragged to the left, the panel widens and the image narrows by as much.
    await dragEdge(-200);
    await expect.poll(width).toBe(840);
    await expect(edge).toHaveAttribute('aria-valuenow', '840');
    await expect.poll(imageWidth).toBe(imageBefore - 200);
    expect(await page.evaluate(() => localStorage.getItem('dicom-desk:report-panel-width'))).toBe('840');

    // Never so wide that the series column and the image get less than 480px of the 1440px window.
    await dragEdge(-1000);
    await expect.poll(width).toBe(1440 - 480);
    // Nor narrower than the minimum.
    await dragEdge(1400);
    await expect.poll(width).toBe(360);

    // The keyboard: arrows step by 32px (Shift: 128), End is the widest.
    await edge.focus();
    await page.keyboard.press('ArrowLeft');
    await expect.poll(width).toBe(392);
    await page.keyboard.press('Shift+ArrowLeft');
    await expect.poll(width).toBe(520);
    await page.keyboard.press('End');
    await expect.poll(width).toBe(960);
    await page.keyboard.press('ArrowRight');
    await expect.poll(width).toBe(928);
    // Those keys sized the panel, not the viewer (End would be the last image).
    await expect(overlay(page)).toContainText(/Im 1 \//);

    // Double-click: back to the default.
    await edge.dblclick();
    await expect.poll(width).toBe(640);

    // The width is kept when the report is hidden and shown again.
    await dragEdge(-100);
    await expect.poll(width).toBe(740);
    await page.getByRole('button', { name: 'Hide report' }).first().click();
    await expect(panel).toHaveCount(0);
    await expect.poll(imageWidth).toBeGreaterThan(imageBefore);
    await page.getByRole('button', { name: 'Write report' }).click();
    await expect.poll(width).toBe(740);
  });

  test('does not throw when a clicked key image is undone at once, and still shows its image toolbar', async ({ page }) => {
    // Syncfusion opens the image toolbar 30 ms after the click; Ctrl+Z replaces the image first, leaving no selection.
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openStudyRow(page, 'PHANTOM, ALPHA');
    await page.getByRole('button', { name: seriesButton('Axial 2.5 mm') }).click();
    await expectSeriesShown(page, 'Axial 2.5 mm');
    await page.getByRole('button', { name: 'Write report' }).click();
    const text = reportText(page);
    await expect(text).toBeVisible({ timeout: 30_000 });

    const addKeyImage = async () => {
      await text.getByRole('heading', { name: 'Findings' }).click();
      await page.getByRole('button', { name: 'Add key image' }).click();
      await expect(text.locator('img')).not.toHaveCount(0);
      return text.locator('img').last();
    };
    for (let i = 0; i < 3; i++) {
      await (await addKeyImage()).click();
      await page.keyboard.press('Control+z');
      await page.waitForTimeout(300);
    }
    // A normal click still opens the image's quick toolbar.
    await (await addKeyImage()).click();
    await expect(page.locator('.e-rte-quick-popup.e-popup-open')).toBeVisible();
    expect(errors).toEqual([]);
  });
});
