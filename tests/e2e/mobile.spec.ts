import { expect, test, type Page } from '@playwright/test';
import {
  SAMPLE_DATA,
  chooseFiles,
  expectSeriesShown,
  openApp,
  overlay,
  sampleFiles,
  seriesButton,
  studyRow,
  touchDrag,
  touchTap,
  viewport,
  viewportPoint,
} from './helpers';

/**
 * Phones: the layouts, and every tool driven by touch. Touches are real touch
 * events (Chrome DevTools Protocol), one to three fingers, on a 390 × 844
 * touch screen emulated with a mobile user agent.
 */
test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

const tools = (page: Page) => page.getByRole('toolbar', { name: 'Image tools' });
const tool = (page: Page, name: RegExp) => tools(page).getByRole('button', { name });
/** Selects a tool with a tap and checks the toolbar shows it selected. */
async function selectTool(page: Page, name: RegExp): Promise<void> {
  await tool(page, name).tap();
  await expect(tool(page, name)).toHaveAttribute('aria-pressed', 'true');
}
const windowLevel = async (page: Page) => (await overlay(page).innerText()).match(/W -?\d+ L -?\d+/)?.[0];

/** Opens a study and one of its series by tapping, as on a phone. */
async function openSeries(page: Page, patient: string, series: string): Promise<void> {
  await studyRow(page, patient).tap();
  await expect(viewport(page)).toBeVisible({ timeout: 45_000 });
  await tool(page, /^Show series panel/).tap();
  await page.getByRole('button', { name: seriesButton(series) }).tap();
  // The series panel covers the image on a phone; choosing a series closes it.
  await expect(page.getByRole('complementary', { name: 'Studies and series' })).toHaveCount(0);
  await expectSeriesShown(page, series);
}

/** The measurement count of the displayed image, read from the metadata panel. */
async function measurementCount(page: Page): Promise<number> {
  await tool(page, /^Show metadata panel/).tap();
  const heading = page.getByRole('complementary', { name: 'DICOM metadata' }).getByRole('heading', { name: /Measurements/ });
  const count = Number((await heading.innerText()).match(/\d+/)?.[0] ?? NaN);
  await tool(page, /^Hide metadata panel/).tap();
  return count;
}

test.describe('phones and touch', () => {
  test('lists studies as cards that fit the screen, and opens one with a tap', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, SAMPLE_DATA, { folder: true });
    // Cards instead of a nine-column table: nothing runs off the screen.
    await expect(page.getByRole('table')).toBeHidden();
    await expect(page.getByRole('list', { name: 'Studies' }).getByRole('listitem')).toHaveCount(3);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
    await expect(studyRow(page, 'PHANTOM, ALPHA')).toContainText('3 series · 97 images');

    // The sort control stands in for the column headers.
    const sort = page.getByRole('combobox', { name: 'Sort' });
    await sort.selectOption('patientName');
    await expect(page.getByRole('list', { name: 'Studies' }).getByRole('listitem').first()).toContainText('PHANTOM, ALPHA');

    await openSeries(page, 'PHANTOM, ALPHA', 'Axial 2.5 mm');
  });

  test('drives window/level, zoom, pan, stack scroll and the scrollbar by touch', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openSeries(page, 'PHANTOM, ALPHA', 'Axial 2.5 mm');
    const centre = await viewportPoint(page);

    // One finger: the selected tool. Stack Scroll to begin with: dragging down moves through the slices.
    await expect(tool(page, /^Stack scroll/)).toHaveAttribute('aria-pressed', 'true');
    await touchDrag(page, [centre], [{ x: centre.x, y: centre.y + 160 }], 12);
    await expect(overlay(page)).not.toContainText('Im 1 / 48');

    // Window/Level, once chosen.
    await selectTool(page, /^Window\/Level/);
    await touchDrag(page, [centre], [{ x: centre.x + 60, y: centre.y + 40 }]);
    await expect.poll(() => windowLevel(page)).not.toBe('W 1500 L -600');

    // Two fingers pinch to zoom, whatever tool is selected.
    await touchDrag(
      page,
      [{ x: centre.x - 30, y: centre.y }, { x: centre.x + 30, y: centre.y }],
      [{ x: centre.x - 110, y: centre.y }, { x: centre.x + 110, y: centre.y }],
    );
    await expect.poll(async () => Number((await overlay(page).innerText()).match(/Zoom (\d+)%/)?.[1])).toBeGreaterThan(150);

    // Three fingers pan: the image moves on screen.
    const before = await viewport(page).screenshot();
    const fingers = [-40, 0, 40].map((dx) => ({ x: centre.x + dx, y: centre.y }));
    await touchDrag(page, fingers, fingers.map((p) => ({ x: p.x + 70, y: p.y + 90 })));
    await expect.poll(async () => (await viewport(page).screenshot()).equals(before)).toBe(false);

    // The slice scrollbar follows a finger too.
    const track = (await page.getByRole('slider', { name: 'Image in series' }).boundingBox())!;
    await touchDrag(
      page,
      [{ x: track.x + track.width / 2, y: track.y + 20 }],
      [{ x: track.x + track.width / 2, y: track.y + track.height - 4 }],
    );
    await expect(overlay(page)).toContainText('Im 48 / 48');
  });

  test('measures, probes and erases by touch', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openSeries(page, 'PHANTOM, ALPHA', 'Axial 2.5 mm');
    const at = (dx: number, dy: number) => viewportPoint(page, dx, dy);

    // Length: drag from one end to the other.
    await selectTool(page, /^Length measurement/);
    await touchDrag(page, [await at(-100, -120)], [await at(100, -120)]);
    // Angle: drag along the first arm, then tap the second arm's end.
    await selectTool(page, /^Angle measurement/);
    await touchDrag(page, [await at(120, 60)], [await at(60, 60)]);
    await page.waitForTimeout(450);
    await touchTap(page, await at(60, 140));
    // Ellipse: from the centre outwards.
    await selectTool(page, /^Elliptical ROI/);
    await touchDrag(page, [await at(-90, 0)], [await at(-60, 30)]);
    expect(await measurementCount(page)).toBe(3);

    // Pointer HU: a tap reads a pixel; the loupe shows what is under the finger.
    await selectTool(page, /^Pointer HU/);
    await expect(page.getByTestId('probe-loupe')).toBeVisible();
    await touchTap(page, await at(0, 100));
    expect(await measurementCount(page)).toBe(4);

    // Erase: a tap on the length line deletes it.
    await selectTool(page, /^Erase measurement/);
    await touchTap(page, await at(0, -120));
    expect(await measurementCount(page)).toBe(3);
  });

  test('stacks the MPR planes and moves them with a crosshairs tap', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openSeries(page, 'PHANTOM, ALPHA', 'Scout');

    // A tap on an unavailable button says why (no hover tooltips on touch). It is
    // aria-disabled, which Playwright treats as not tappable, so the tap is forced.
    await tool(page, /^MPR \(M\)/).tap({ force: true });
    await expect(page.getByTestId('toast')).toContainText('MPR needs at least 5 slices; this series has 1.');

    await tool(page, /^Show series panel/).tap();
    await page.getByRole('button', { name: seriesButton('Axial 2.5 mm') }).tap();
    await expectSeriesShown(page, 'Axial 2.5 mm');
    await tool(page, /^MPR \(M\)/).tap();
    await expect(page.getByTestId('mpr-counter-coronal')).toHaveText(/\/ 256 slices/, { timeout: 30_000 });

    // Portrait phone: one plane per row, each the full width.
    const boxes = await Promise.all(
      ['axial', 'sagittal', 'coronal'].map(async (p) => (await page.getByTestId(`mpr-viewport-${p}`).boundingBox())!),
    );
    expect(boxes[1]!.y).toBeGreaterThan(boxes[0]!.y + boxes[0]!.height - 1);
    expect(boxes[2]!.y).toBeGreaterThan(boxes[1]!.y + boxes[1]!.height - 1);
    for (const box of boxes) expect(box.width).toBeGreaterThan(300);

    await selectTool(page, /^Crosshairs/);
    const sagittal = await page.getByTestId('mpr-counter-sagittal').innerText();
    const axial = boxes[0]!;
    await page.waitForTimeout(450);
    // Clear of the reference lines, which a touch would pick up and drag instead.
    await touchTap(page, { x: axial.x + axial.width * 0.3, y: axial.y + axial.height * 0.7 });
    await expect(page.getByTestId('mpr-counter-sagittal')).not.toHaveText(sagittal);
  });

  test('dragging the MPR crosshairs by touch moves the planes, not the slice or the window/level', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openSeries(page, 'PHANTOM, ALPHA', 'Axial 2.5 mm');
    await tool(page, /^MPR \(M\)/).tap();
    await expect(page.getByTestId('mpr-counter-coronal')).toHaveText(/\/ 256 slices/, { timeout: 30_000 });
    // Stack Scroll holds the finger to begin with; the crosshairs lines are still draggable.
    await expect(tool(page, /^Stack scroll/)).toHaveAttribute('aria-pressed', 'true');

    const levels = () =>
      page
        .getByTestId('mpr-overlay')
        .allInnerTexts()
        .then((texts) => texts.map((t) => t.match(/W -?\d+ L -?\d+/)?.[0]));
    const before = await levels();
    const sagittal = await page.getByTestId('mpr-counter-sagittal').innerText();
    const axialSlice = await page.getByTestId('mpr-counter-axial').innerText();
    const axial = (await page.getByTestId('mpr-viewport-axial').boundingBox())!;
    const centre = { x: axial.x + axial.width / 2, y: axial.y + axial.height / 2 };
    await touchDrag(page, [centre], [{ x: centre.x + 50, y: centre.y + 30 }]);

    // The planes moved with the finger...
    await expect(page.getByTestId('mpr-counter-sagittal')).not.toHaveText(sagittal);
    // ...the plane dragged on kept its slice, and the window/level stayed as it was.
    await expect(page.getByTestId('mpr-counter-axial')).toHaveText(axialSlice);
    expect(await levels()).toEqual(before);
  });

  test('copies the displayed image to the clipboard', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openSeries(page, 'PHANTOM, ALPHA', 'Axial 2.5 mm');
    await page.getByRole('group', { name: 'Image navigation' }).getByRole('button', { name: 'Copy image to clipboard' }).tap();
    await expect(page.getByTestId('toast')).toHaveText('Image copied to the clipboard.');
    const copied = await page.evaluate(async () => {
      const [item] = await navigator.clipboard.read();
      const blob = await item!.getType('image/png');
      const bitmap = await createImageBitmap(blob);
      return { type: blob.type, width: bitmap.width, height: bitmap.height };
    });
    expect(copied.type).toBe('image/png');
    expect(copied.width).toBeGreaterThan(300);
    expect(copied.height).toBeGreaterThan(300);
  });

  test('keeps the main tools in view and slides the rest with the arrows', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openSeries(page, 'PHANTOM, ALPHA', 'Axial 2.5 mm');

    // The top row: back to the studies and the tools used most, all within the toolbar's width, nothing to scroll.
    const main = tools(page).getByRole('group', { name: 'Main tools' });
    const names = ['Back to the study list', 'Window/Level (W)', 'Stack scroll (S)', 'Zoom (Z)', 'Pan (P)', 'Length measurement (L)'];
    expect(await main.getByRole('button').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')))).toEqual(names);
    const bar = (await tools(page).boundingBox())!;
    for (const name of names) {
      const box = (await main.getByRole('button', { name }).boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(bar.x);
      expect(box.x + box.width).toBeLessThanOrEqual(bar.x + bar.width);
    }
    expect(await main.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);

    // The row below starts with the series and slides with its arrows, which only show where there is more.
    const more = tools(page).getByRole('group', { name: 'More tools' });
    await expect(more.getByRole('button').first()).toHaveAccessibleName('Show series panel');
    // The report beside it, in view without sliding.
    await expect(more.getByRole('button', { name: 'Write report' })).toBeInViewport({ ratio: 1 });
    const row = more.locator(':scope > div');
    const before = more.locator(':scope > button[title="Earlier tools"]');
    const after = more.locator(':scope > button[title="More tools"]');
    await expect(before).toHaveCSS('opacity', '0');
    await after.tap();
    await expect.poll(() => row.evaluate((el) => el.scrollLeft)).toBeGreaterThan(100);
    await expect(before).toHaveCSS('opacity', '1');
    await row.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
    await expect(after).toHaveCSS('opacity', '0');
    await expect(tool(page, /^Upload/)).toBeInViewport();
  });

  test('shows a key image’s details whole, its actions below them', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openSeries(page, 'PHANTOM, ALPHA', 'Axial 2.5 mm');
    await page.getByRole('button', { name: 'Key image', exact: true }).tap();
    await page.getByRole('menuitem', { name: 'Full image' }).tap();
    await tool(page, /^Show series panel/).tap();
    await page.getByRole('button', { name: /^Key images of this study: 1/ }).tap();
    const dialog = page.getByRole('dialog', { name: 'Key images' });
    await expect(dialog).toBeVisible();

    // Too narrow for both on one line: the actions go below the details instead of squeezing them.
    const details = dialog.getByTestId('key-image-details');
    const detailsBox = (await details.boundingBox())!;
    const actionsBox = (await dialog.getByTestId('key-image-actions').boundingBox())!;
    const dialogBox = (await dialog.boundingBox())!;
    expect(actionsBox.y).toBeGreaterThanOrEqual(detailsBox.y + detailsBox.height);
    expect(actionsBox.x + actionsBox.width).toBeLessThanOrEqual(dialogBox.x + dialogBox.width);
    // The caption is not cut short, and the kind and size each stay on one line.
    expect(await details.locator('p').first().evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    for (const text of ['Full image', /^\d+ × \d+ px$/]) {
      expect((await details.getByText(text).boundingBox())!.height).toBeLessThan(20);
    }
  });
});
