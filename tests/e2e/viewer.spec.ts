import { expect, test } from '@playwright/test';
import {
  SAMPLE_DATA,
  chooseFiles,
  counter,
  dragOnViewport,
  expectSeriesShown,
  openApp,
  openStudyRow,
  overlay,
  sliceSlider,
  sampleFiles,
  seriesButton,
  studyRow,
  viewport,
  viewportPoint,
  windowLevel,
} from './helpers';

test.describe('DICOM Desk main workflow', () => {
  // Collected for every test: the CSP must not block anything the app needs.
  let cspViolations: string[];
  test.beforeEach(async ({ page }) => {
    cspViolations = [];
    page.on('console', (message) => {
      if (/Content Security Policy|Refused to/i.test(message.text())) cspViolations.push(message.text());
    });
  });
  test.afterEach(() => {
    expect(cspViolations).toEqual([]);
  });

  test('starts on an empty study list with the upload options and a privacy-preserving policy', async ({ page }) => {
    const response = await page.goto('/');
    const csp = response?.headers()['content-security-policy'] ?? '';
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("'wasm-unsafe-eval'");

    await openApp(page);
    await expect(page.getByRole('heading', { name: 'Study list' })).toBeVisible();
    await expect(page.getByText('No studies yet. Use Upload DICOM or Upload folder below to open your files.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Upload DICOM', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Upload folder', exact: true })).toBeVisible();
    await expect(page.getByText('Files are read locally in your browser and are never uploaded to a server.')).toBeVisible();
  });

  test('opens a whole folder, lists its studies and explains rejected files', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, SAMPLE_DATA, { folder: true });

    for (const patient of ['PHANTOM, ALPHA', 'PHANTOM, BETA', 'PHANTOM, EDGE']) {
      await expect(studyRow(page, patient)).toBeVisible();
    }
    await expect(page.getByText('3 studies')).toBeVisible();
    // All series of a study are listed: the CT study has a scout, an axial and a JPEG 2000 axial series.
    await expect(studyRow(page, 'PHANTOM, ALPHA')).toContainText('97');
    await expect(page.getByText('9 files could not be loaded.')).toBeVisible();

    await openStudyRow(page, 'PHANTOM, EDGE');
    const sidebar = page.getByRole('complementary', { name: 'Studies and series' });
    // The series column shows the open study; the others are a click away.
    await expect(sidebar.getByRole('button', { name: seriesButton('Decode fallback') })).toBeVisible();
    await expect(sidebar.getByRole('button', { name: seriesButton('Axial 2.5 mm') })).toHaveCount(0);
    await expect(sidebar.getByRole('button', { name: '2 more studies' })).toBeVisible();
    // Its first image cannot be decoded, so image 2 is shown.
    await expectSeriesShown(page, 'Decode fallback');
    await expect(overlay(page)).toContainText('Im 2 / 3');
    // The undecodable image settles as failed: loading finishes at 2 of 3.
    const fallbackCard = sidebar.getByRole('button', { name: seriesButton('Decode fallback') });
    await expect(fallbackCard).toContainText('2/3');
    await expect(fallbackCard.getByText('Loading')).toHaveCount(0);
    await expect(page.getByText('1 image could not be decoded and was skipped.')).toBeVisible();

    await page.getByRole('button', { name: /^Import report/ }).click();
    const report = page.getByRole('dialog', { name: 'Import report' });
    await expect(report.getByRole('tab', { name: /Images 148/ })).toBeVisible();
    await expect(report.getByText(/1 system file ignored/)).toBeVisible();
    await report.getByRole('tab', { name: /Not loaded 9/ }).click();
    for (const reason of [
      'Not a DICOM file',
      'The file is truncated',
      'Multi-frame image (4 frames)',
      'Contains no image data',
      'MPEG2 Main Profile',
      'Deflated Explicit VR Little Endian',
      'Required identifiers are missing',
      'DICOMDIR index file',
      'Duplicate of',
    ]) {
      await expect(report.getByText(reason, { exact: false }).first()).toBeVisible();
    }
    // Folder-relative paths are kept.
    await expect(report.getByText('synthetic/edge-cases').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(report).toBeHidden();
  });

  test('navigates slices with the wheel, keyboard, scrollbar and Stack Scroll tool', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openStudyRow(page, 'PHANTOM, ALPHA');
    await page.getByRole('button', { name: seriesButton('Axial 2.5 mm') }).click();
    await expectSeriesShown(page, 'Axial 2.5 mm');
    await expect(counter(page)).toHaveText(/1 \/ 48/);

    // The displayed series loads completely in the background; its card counts cached images.
    const card = page.getByRole('button', { name: seriesButton('Axial 2.5 mm') });
    await expect(card).toContainText('48/48');
    await expect(card.getByText('Loading')).toHaveCount(0);

    const centre = await viewport(page).boundingBox();
    await page.mouse.move(centre!.x + centre!.width / 2, centre!.y + centre!.height / 2);
    for (let i = 0; i < 3; i++) {
      await page.mouse.wheel(0, 100);
      await page.waitForTimeout(150);
    }
    await expect(counter(page)).toHaveText(/4 \/ 48/);
    await expect(overlay(page)).toContainText('Im 4 / 48');

    await page.keyboard.press('ArrowDown');
    await expect(counter(page)).toHaveText(/5 \/ 48/);
    await page.keyboard.press('End');
    await expect(counter(page)).toHaveText(/48 \/ 48/);
    await page.keyboard.press('ArrowUp');
    await expect(counter(page)).toHaveText(/47 \/ 48/);

    // The invert toggle at the top of the scrollbar.
    const navigation = page.getByRole('group', { name: 'Image navigation' });
    await navigation.getByRole('button', { name: 'Invert image' }).click();
    await expect(navigation.getByRole('button', { name: 'Invert image' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByRole('toolbar', { name: 'Image tools' }).getByRole('button', { name: 'Invert (I)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await navigation.getByRole('button', { name: 'Invert image' }).click();
    await expect(navigation.getByRole('button', { name: 'Invert image' })).toHaveAttribute('aria-pressed', 'false');
    await page.keyboard.press('Home');
    await expect(counter(page)).toHaveText(/1 \/ 48/);

    // The scrollbar: clicking the bottom of the track jumps to the last image; dragging moves along the stack.
    const track = (await sliceSlider(page).boundingBox())!;
    const trackX = track.x + track.width / 2;
    await page.mouse.click(trackX, track.y + track.height - 2);
    await expect(counter(page)).toHaveText(/48 \/ 48/);
    await expect(sliceSlider(page)).toHaveAttribute('aria-valuenow', '48');
    await page.mouse.move(trackX, track.y + track.height - 2);
    await page.mouse.down();
    await page.mouse.move(trackX, track.y + track.height / 2, { steps: 6 });
    await page.mouse.up();
    await expect(counter(page)).toHaveText(/2[3-6] \/ 48/);

    // Stack Scroll on the left button: dragging down moves forward through the stack.
    await page.keyboard.press('Home');
    await expect(counter(page)).toHaveText(/1 \/ 48/);
    const tools = page.getByRole('toolbar', { name: 'Image tools' });
    await tools.getByRole('button', { name: 'Stack scroll (S)' }).click();
    await expect(tools.getByRole('button', { name: 'Stack scroll (S)' })).toHaveAttribute('aria-pressed', 'true');
    await dragOnViewport(page, { dx: 0, dy: -100 }, { dx: 0, dy: 150 });
    await expect.poll(async () => Number((await counter(page).innerText()).split(' ')[0])).toBeGreaterThan(1);
  });

  test('applies window/level, zoom, invert and reset', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openStudyRow(page, 'PHANTOM, ALPHA');
    await page.getByRole('button', { name: seriesButton('Axial 2.5 mm') }).click();
    await expectSeriesShown(page, 'Axial 2.5 mm');
    await expect(overlay(page)).toContainText('W 1500 L -600');

    const tools = page.getByRole('toolbar', { name: 'Image tools' });
    // With the series column open, every toolbar button fits on common laptop widths without scrolling.
    for (const width of [1440, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await expect
        .poll(() => tools.evaluate((el) => el.scrollWidth - el.clientWidth), { message: `toolbar overflows at ${width}px` })
        .toBeLessThanOrEqual(0);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(tools.getByRole('button', { name: 'Window/Level (W)' })).toHaveAttribute('aria-pressed', 'true');
    await dragOnViewport(page, { dx: 0, dy: 0 }, { dx: 80, dy: 40 });
    await expect.poll(() => windowLevel(page)).not.toBe('W 1500 L -600');

    await tools.getByRole('button', { name: 'Zoom (Z)' }).click();
    await expect(tools.getByRole('button', { name: 'Zoom (Z)' })).toHaveAttribute('aria-pressed', 'true');
    await expect(tools.getByRole('button', { name: 'Window/Level (W)' })).toHaveAttribute('aria-pressed', 'false');
    await dragOnViewport(page, { dx: 0, dy: 0 }, { dx: 0, dy: 100 });
    await expect(overlay(page)).not.toContainText('Zoom 100%');

    await page.keyboard.press('i');
    await expect(overlay(page)).toContainText('INV');
    await expect(tools.getByRole('button', { name: 'Invert (I)' })).toHaveAttribute('aria-pressed', 'true');

    await tools.getByRole('button', { name: 'Reset view (R)' }).click();
    await expect(overlay(page)).toContainText('W 1500 L -600');
    await expect(overlay(page)).toContainText('Zoom 100%');
    await expect(overlay(page)).not.toContainText('INV');
  });

  test('measures length, angle and an ROI, lists and deletes measurements', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openStudyRow(page, 'PHANTOM, ALPHA');
    await page.getByRole('button', { name: seriesButton('Axial 2.5 mm') }).click();
    await expectSeriesShown(page, 'Axial 2.5 mm');
    for (let i = 0; i < 24; i++) await page.keyboard.press('ArrowDown');
    await expect(overlay(page)).toContainText('Loc 60 mm');

    // The metadata panel is closed by default; the toolbar opens it.
    const panel = page.getByRole('complementary', { name: 'DICOM metadata' });
    await expect(panel).toHaveCount(0);
    await page.getByRole('button', { name: 'Show metadata panel' }).click();
    const measurements = panel.getByRole('heading', { name: /Measurements/ });
    await expect(measurements).toHaveText(/Measurements\s*0/);

    const list = panel.getByRole('region', { name: /Measurements/ });
    await page.keyboard.press('l');
    await dragOnViewport(page, { dx: -120, dy: -150 }, { dx: 120, dy: -150 });
    await expect(list.getByText(/^\d+\.\d mm$/)).toBeVisible();

    await page.keyboard.press('a');
    await dragOnViewport(page, { dx: 160, dy: 120 }, { dx: 100, dy: 120 });
    const vertex = await viewportPoint(page, 100, 200);
    await page.mouse.click(vertex.x, vertex.y);
    await expect(list.getByText(/^90\.0°$/)).toBeVisible();

    await page.keyboard.press('e');
    // Centre of the ellipse first, then drag outwards.
    await dragOnViewport(page, { dx: -110, dy: -15 }, { dx: -75, dy: 20 });
    await expect(list.getByText(/^Mean -8\d\d\.\d HU$/)).toBeVisible();
    await expect(page.getByRole('button', { name: /^Measurements in this study: 3\./ })).toBeVisible();
    await expect(measurements).toHaveText(/Measurements\s*3/);

    // Measurements stay with their image.
    await page.keyboard.press('ArrowDown');
    await expect(measurements).toHaveText(/Measurements\s*0/);
    await expect(panel.getByText('3 more measurements on other images in this series.')).toBeVisible();
    await page.keyboard.press('ArrowUp');
    await expect(measurements).toHaveText(/Measurements\s*3/);

    await panel.getByRole('button', { name: /Angle\s*90\.0°/ }).click();
    await page.keyboard.press('Delete');
    await expect(measurements).toHaveText(/Measurements\s*2/);
    await panel.getByRole('button', { name: 'Delete all measurements on this image' }).click();
    await expect(measurements).toHaveText(/Measurements\s*0/);
  });

  test('decodes JPEG 2000 and JPEG-LS images with the WASM codecs', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-compressed'));
    for (const [patient, series] of [
      ['PHANTOM, ALPHA', 'Axial 2.5 mm (JPEG 2000)'],
      ['PHANTOM, BETA', 'T1 axial (JPEG-LS)'],
    ] as const) {
      // Each series is in its own study; the toolbar's Studies button returns to the list.
      if (patient !== 'PHANTOM, ALPHA') await page.getByRole('button', { name: 'Back to the study list' }).click();
      await openStudyRow(page, patient);
      await page.getByRole('button', { name: seriesButton(series) }).click();
      await expectSeriesShown(page, series);
      await page.keyboard.press('PageDown');
      await expect(overlay(page)).toContainText('Im 11 /');
      await expect(page.locator('main [role="alert"]')).toHaveCount(0);
    }
  });

  test('closes everything and returns to the study list', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-mr'));
    await openStudyRow(page, 'PHANTOM, BETA');
    await expectSeriesShown(page, 'T1 axial');
    await page.getByRole('button', { name: 'Close all images' }).click();
    await expect(page.getByRole('heading', { name: 'Study list' })).toBeVisible();
    await expect(studyRow(page, 'PHANTOM, BETA')).toHaveCount(0);
    await expect(page.getByRole('complementary', { name: 'Studies and series' })).toHaveCount(0);
  });
});
