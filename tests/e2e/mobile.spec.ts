import { expect, test, type Locator, type Page } from '@playwright/test';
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
  touchFingers,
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

/** The report's text, read through the editor (it draws its pages on a canvas). */
async function reportText(report: Locator): Promise<string> {
  const sfdt = await report.locator('.e-documenteditorcontainer').evaluate((element) => {
    const host = element as unknown as { ej2_instances?: { documentEditor: { serialize(): string } }[] };
    return host.ej2_instances?.[0]?.documentEditor.serialize() ?? '';
  });
  const runs: string[] = [];
  JSON.parse(sfdt || '{}', (key, value: unknown) => {
    if ((key === 'text' || key === 'tlp') && typeof value === 'string') runs.push(value);
    return value;
  });
  return runs.join('\n');
}

/** The editor's layout (pages, or text reflowed to the width) and zoom. */
const editorView = (report: Locator) =>
  report.locator('.e-documenteditorcontainer').evaluate((element) => {
    const host = element as unknown as { ej2_instances?: { documentEditor: { layoutType: string; zoomFactor: number } }[] };
    const editor = host.ej2_instances?.[0]?.documentEditor;
    return { layout: editor?.layoutType, zoom: editor?.zoomFactor ?? 0 };
  });

/**
 * The report's images: the width each is shown at and the width the document
 * keeps (CSS pixels), with the view's width.
 */
const reportImages = (report: Locator) =>
  report.locator('.e-documenteditorcontainer').evaluate((element) => {
    interface Box {
      childWidgets?: Box[];
      children?: { imageString?: string; width: number }[];
    }
    const host = element as unknown as {
      ej2_instances?: {
        documentEditor: {
          serialize(): string;
          documentHelper: { pages: { bodyWidgets: Box[] }[]; viewerContainer: HTMLElement };
        };
      }[];
    };
    const editor = host.ej2_instances![0]!.documentEditor;
    const shown: number[] = [];
    const walk = (box: Box) => {
      for (const child of box.childWidgets ?? []) {
        for (const item of child.children ?? []) if (item.imageString !== undefined) shown.push(item.width);
        walk(child);
      }
    };
    for (const page of editor.documentHelper.pages) for (const body of page.bodyWidgets) walk(body);
    const kept: number[] = [];
    JSON.parse(editor.serialize(), (_key, value: unknown) => {
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        const item = value as Record<string, unknown>;
        const width = item.width ?? item.w;
        // Points in the document; pixels on screen.
        if (typeof width === 'number' && Object.keys(item).some((key) => /img|image/i.test(key))) kept.push((width * 4) / 3);
      }
      return value;
    });
    return { view: editor.documentHelper.viewerContainer.clientWidth, shown, kept };
  });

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

    // Pointer HU: a tap reads a pixel. The loupe above the finger shows it; there is no corner loupe on a phone.
    await selectTool(page, /^Pointer HU/);
    await expect(page.getByTestId('probe-loupe')).toHaveCount(0);
    await touchTap(page, await at(0, 100));
    expect(await measurementCount(page)).toBe(4);

    // Erase: a tap on the length line deletes it.
    await selectTool(page, /^Erase measurement/);
    await touchTap(page, await at(0, -120));
    expect(await measurementCount(page)).toBe(3);
  });

  test('magnifies what is under the finger in a loupe above it, with every tool but Magnify', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openSeries(page, 'PHANTOM, ALPHA', 'Axial 2.5 mm');
    const loupe = page.getByTestId('touch-loupe');
    const at = (dx: number, dy: number) => viewportPoint(page, dx, dy);
    await expect(loupe).toBeHidden();

    // Length: while the finger draws, the loupe is centred above it, clear of the fingertip...
    await selectTool(page, /^Length measurement/);
    const start = await at(-40, 60);
    const end = await at(20, 60);
    const fingers = await touchFingers(page);
    await fingers.down(start);
    for (const t of [0.25, 0.5, 0.75, 1]) {
      await fingers.move({ x: start.x + (end.x - start.x) * t, y: start.y });
      await page.waitForTimeout(16);
    }
    await expect(loupe).toBeVisible();
    await expect
      .poll(async () => {
        const box = (await loupe.boundingBox())!;
        return [Math.round(box.x + box.width / 2 - end.x), box.y + box.height <= end.y - 40];
      })
      .toEqual([0, true]);
    // ...magnifies the image (not just black) and the line being drawn.
    const lit = () =>
      loupe.locator('canvas').evaluate((canvas: HTMLCanvasElement) => {
        const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
        return data.some((value, i) => i % 4 !== 3 && value > 40);
      });
    await expect.poll(lit).toBe(true);
    await expect(page.getByTestId('touch-loupe-marks').locator('line, path, polyline').first()).toBeAttached();
    // It goes when the finger lifts, and the line is drawn as without it.
    await fingers.lift();
    await expect(loupe).toBeHidden();
    expect(await measurementCount(page)).toBe(1);

    // Stack Scroll: near the top there is no room above, so it sits beside the finger, away from the edge.
    await selectTool(page, /^Stack scroll/);
    const pane = (await viewport(page).boundingBox())!;
    const high = { x: pane.x + pane.width * 0.75, y: pane.y + 50 };
    const scroll = await touchFingers(page);
    await scroll.down(high);
    await scroll.move({ x: high.x, y: high.y + 4 });
    await expect(loupe).toBeVisible();
    const beside = (await loupe.boundingBox())!;
    expect(beside.x + beside.width).toBeLessThanOrEqual(high.x - 40 + 1);
    expect(beside.y).toBeGreaterThanOrEqual(pane.y);
    // A second finger (pinch, pan) puts it away until the fingers lift.
    await scroll.down({ x: high.x, y: high.y + 4 }, await at(-80, 80));
    await expect(loupe).toBeHidden();
    await scroll.move({ x: high.x, y: high.y + 30 }, await at(-80, 120));
    await expect(loupe).toBeHidden();
    await scroll.lift();
    await expect(loupe).toBeHidden();

    // Magnify has its own lens under the finger: no loupe then.
    await selectTool(page, /^Magnify/);
    await expect(loupe).toHaveCount(0);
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

    // A plane shows the loupe above the finger too.
    const loupe = page.getByTestId('mpr-pane').filter({ has: page.getByTestId('mpr-viewport-axial') }).getByTestId('touch-loupe');
    const point = { x: axial.x + axial.width * 0.3, y: axial.y + axial.height * 0.8 };
    const finger = await touchFingers(page);
    await finger.down(point);
    await finger.move({ x: point.x, y: point.y - 4 });
    await expect(loupe).toBeVisible();
    await finger.lift();
    await expect(loupe).toBeHidden();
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

  test('writes a report by touch: the patient in sight, a formatting bar, the image on screen, the rest in a sheet', async ({
    page,
  }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openSeries(page, 'PHANTOM, ALPHA', 'Axial 2.5 mm');
    await tools(page).getByRole('button', { name: 'Write report' }).tap();
    const report = page.getByRole('complementary', { name: 'Report' });
    await expect(report.locator('.e-documenteditor').first()).toBeVisible({ timeout: 60_000 });

    // Whose report it is stays in sight; the editor's ribbon and status bar give way to controls for a finger,
    // and its text is reflowed to the screen at 100%, to be read and written.
    await expect(report.getByTestId('report-patient')).toContainText('PHANTOM, ALPHA');
    await expect(report.locator('.e-de-ctnr-ribbon')).toBeHidden();
    await expect(report.locator('.e-de-status-bar')).toBeHidden();
    expect(await editorView(report)).toEqual({ layout: 'Continuous', zoom: 1 });

    // A blank report is not a changed one: the template goes in without asking.
    await report.getByRole('combobox', { name: 'Report template' }).tap();
    await page.getByRole('option', { name: 'Standard report' }).tap();
    await expect(page.getByRole('dialog', { name: /Start the report over/ })).toHaveCount(0);
    await expect.poll(() => reportText(report), { timeout: 30_000 }).toContain('PHANTOM, ALPHA');

    // The formatting bar follows the caret, and leaves the focus (and a phone's keyboard) in the report.
    const bar = report.getByRole('toolbar', { name: 'Formatting' });
    const bold = bar.getByRole('button', { name: 'Bold' });
    await report.locator('.e-documenteditor').first().tap({ position: { x: 150, y: 40 } });
    await page.keyboard.press('Control+Home');
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Liver ');
    const wasBold = await report.locator('.e-documenteditorcontainer').evaluate((element) => {
      const host = element as unknown as { ej2_instances?: { documentEditor: { selection: { characterFormat: { bold: boolean } } } }[] };
      return host.ej2_instances?.[0]?.documentEditor.selection.characterFormat.bold === true;
    });
    await expect(bold).toHaveAttribute('aria-pressed', String(wasBold));
    // Bold applies to what is typed next.
    await bold.tap();
    expect(await page.evaluate(() => document.activeElement?.closest('.e-documenteditor') != null)).toBe(true);
    await page.keyboard.type('normal.');
    await expect(bold).toHaveAttribute('aria-pressed', String(!wasBold));
    await expect(bar.getByRole('button', { name: 'Undo' })).toBeEnabled();
    await bar.getByRole('button', { name: 'Bulleted list' }).tap();
    await expect(bar.getByRole('button', { name: 'Bulleted list' })).toHaveAttribute('aria-pressed', 'true');
    await bar.getByRole('button', { name: 'Bulleted list' }).tap();
    await expect(bar.getByRole('button', { name: 'Bulleted list' })).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => reportText(report)).toMatch(/Liver\W*normal\./);

    // The image on screen, with a tap; a message over the report says it is in.
    await report.getByRole('button', { name: 'Add the image on screen' }).tap();
    await expect(report.getByTestId('toast')).toHaveText('Image added to the report.');
    // Once: the image area's message is not shown over the report as well.
    await expect(page.getByTestId('toast')).toHaveCount(1);
    // As wide as the screen at most; the document keeps the image's own (print) size, wider.
    const fitted = await reportImages(report);
    expect(fitted.shown).toHaveLength(1);
    expect(fitted.shown[0]).toBeLessThan(fitted.view);
    expect(fitted.kept[0]).toBeGreaterThan(fitted.shown[0]! + 50);
    await expect(report.getByRole('button', { name: /^Key images/ })).toHaveAccessibleName('Key images (1)');
    expect(await reportText(report)).toMatch(/Key image: Axial 2\.5 mm, image \d+ of \d+/);

    // The full ribbon on request.
    await bar.getByRole('button', { name: 'All tools' }).tap();
    await expect(report.locator('.e-de-ctnr-ribbon')).toBeVisible();
    await bar.getByRole('button', { name: 'All tools' }).tap();
    await expect(report.locator('.e-de-ctnr-ribbon')).toBeHidden();

    // The rest in a sheet: the name, page view, printing, export and discarding.
    await report.getByRole('button', { name: 'Report actions' }).tap();
    const sheet = page.getByRole('dialog', { name: 'Report' });
    await expect(sheet.getByRole('textbox', { name: /Report name/ })).toHaveValue('PHANTOM, ALPHA');
    for (const name of [/^Print or save as PDF/, /^Export Word file/, /^Discard report/]) {
      await expect(sheet.getByRole('button', { name })).toBeVisible();
    }
    // Page view: the printed page, fitted to the screen's width.
    await sheet.getByRole('switch', { name: /^Page view/ }).tap();
    await expect(sheet).toBeHidden();
    await expect.poll(() => editorView(report)).toMatchObject({ layout: 'Pages' });
    await expect.poll(async () => (await editorView(report)).zoom).toBeLessThan(0.6);
    // On the printed page, the image at its own size.
    const printed = await reportImages(report);
    expect(printed.shown[0]).toBeCloseTo(printed.kept[0]!, 0);
    expect(printed.kept).toEqual(fitted.kept);

    // Back to the image keeps the draft without asking.
    await report.getByRole('button', { name: 'Back to the image' }).tap();
    await expect(report).toHaveCount(0);
    await expect(page.getByRole('dialog', { name: 'Close the report?' })).toHaveCount(0);
    await expect(page.getByTestId('toast')).toHaveText('Report draft kept. Tap Report to carry on.');
    // The Report button marks the draft, a dot on its icon's corner.
    const reportButton = tools(page).getByRole('button', { name: 'Write report (draft kept)' });
    const dot = (await reportButton.getByTestId('report-draft-dot').boundingBox())!;
    const icon = (await reportButton.locator('svg').boundingBox())!;
    expect(dot.x + dot.width / 2).toBeGreaterThan(icon.x + icon.width / 2);
    expect(dot.x + dot.width / 2).toBeLessThan(icon.x + icon.width + dot.width);
    expect(dot.y + dot.height / 2).toBeLessThan(icon.y + icon.height / 2);
    expect(dot.y + dot.height / 2).toBeGreaterThan(icon.y - dot.height);
    // So does the study's card, its name giving way to it.
    await tool(page, /^Back to the study list/).tap();
    const card = studyRow(page, 'PHANTOM, ALPHA');
    await expect(card.getByTestId('report-draft-badge')).toBeVisible();
    const badge = (await card.getByTestId('report-draft-badge').boundingBox())!;
    const cardBox = (await card.boundingBox())!;
    expect(badge.x + badge.width).toBeLessThanOrEqual(cardBox.x + cardBox.width);
    await openSeries(page, 'PHANTOM, ALPHA', 'Axial 2.5 mm');
    await tools(page).getByRole('button', { name: 'Write report (draft kept)' }).tap();
    await expect.poll(() => reportText(report)).toMatch(/Liver\W*normal\./);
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
