import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { writeZip } from '../support/zipWriter';
import {
  SAMPLE_DATA,
  addStudies,
  chooseFiles,
  counter,
  dragOnViewport,
  expectSeriesShown,
  openApp,
  openUploadDialog,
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
    const response = await page.goto('/app');
    const csp = response?.headers()['content-security-policy'] ?? '';
    expect(csp).toContain("connect-src 'self'");
    expect(csp).toContain("'wasm-unsafe-eval'");

    await openApp(page);
    await expect(page.getByRole('heading', { name: 'Study list' })).toBeVisible();
    // The table and the phone cards both carry it; one of them is shown.
    await expect(page.getByText('No studies yet. Choose DICOM files, a folder or a ZIP archive below.').filter({ visible: true })).toBeVisible();
    await expect(
      page.getByRole('main').getByText('Files are read locally in your browser and are never uploaded to a server.'),
    ).toBeVisible();

    // The study list offers every way in directly, without a dialog.
    for (const name of ['Select files', 'Select folder', 'Select ZIP']) {
      await expect(addStudies(page).getByRole('button', { name })).toBeVisible();
    }
    await expect(page.getByRole('button', { name: 'Upload', exact: true })).toHaveCount(0);
    // Cancelling the chooser changes nothing.
    const chooser = page.waitForEvent('filechooser');
    await addStudies(page).getByRole('button', { name: 'Select ZIP' }).click();
    await (await chooser).setFiles([]);
    await expect(page.getByText('No studies loaded yet')).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('shows the study list loading, not empty, until it knows whether a saved list comes back', async ({ page }) => {
    // Who is signed in (and so whether there is a saved list) is held back for a moment.
    let answer: () => void = () => undefined;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    await page.route('**/api/auth/me', async (route) => {
      await answered;
      await route.continue();
    });
    await openApp(page);
    await expect(page.getByText('Loading your saved studies…').filter({ visible: true })).toBeVisible();
    await expect(page.getByText('Loading your studies…')).toBeVisible();
    await expect(page.getByText('No studies loaded yet')).toHaveCount(0);

    answer();
    await expect(page.getByText('No studies loaded yet')).toBeVisible();
    await expect(page.getByText('Loading your saved studies…')).toHaveCount(0);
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

  test('opens a ZIP archive chosen with Select ZIP, or dropped on the upload dialog', async ({ page }) => {
    const zip = writeZip([
      ...sampleFiles('phantom-mr').map((path) => ({ path: `MR/${basename(path)}`, data: readFileSync(path) })),
      { path: 'MR/readme.txt', data: 'not an image' },
      { path: 'MR/locked.dcm', data: 'x', method: 'store' as const, encrypted: true },
      { path: '__MACOSX/MR/._MR.001.dcm', data: 'resource fork' },
    ]);

    await openApp(page);
    await chooseFiles(page, { name: 'mr-study.zip', mimeType: 'application/zip', buffer: Buffer.from(zip) }, { zip: true });

    await expect(studyRow(page, 'PHANTOM, BETA')).toContainText('24');
    await expect(page.getByText('2 files could not be loaded.')).toBeVisible();
    await page.getByRole('button', { name: 'View import report' }).click();
    const report = page.getByRole('dialog', { name: 'Import report' });
    await expect(report.getByText(/1 system file ignored/)).toBeVisible();
    await report.getByRole('tab', { name: /Not loaded 2/ }).click();
    await expect(report.getByText('Not a DICOM file', { exact: false })).toBeVisible();
    await expect(report.getByText('This file inside the ZIP archive cannot be extracted.')).toBeVisible();
    await expect(report.getByText('mr-study.zip/MR').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(report).toBeHidden();

    // In the viewer, Upload opens a dialog offering every way in.
    await openStudyRow(page, 'PHANTOM, BETA');
    await expectSeriesShown(page, 'T1 axial');
    const dialog = await openUploadDialog(page);
    await expect(dialog.getByText('Drag and drop DICOM files, a folder or a ZIP archive')).toBeVisible();
    for (const name of ['Select files', 'Select folder', 'Select ZIP']) {
      await expect(dialog.getByRole('button', { name })).toBeVisible();
    }
    await expect(dialog.getByText('Files are read locally in your browser and are never uploaded to a server.')).toBeVisible();
    // Cancelling the chooser keeps the dialog open.
    const chooser = page.waitForEvent('filechooser');
    await dialog.getByRole('button', { name: 'Select ZIP' }).click();
    await (await chooser).setFiles([]);
    await expect(dialog).toBeVisible();

    // The same archive dropped on the dialog: every image is already loaded, so all are duplicates.
    const zone = dialog.getByTestId('upload-drop-zone');
    const dataTransfer = await page.evaluateHandle((base64) => {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], 'mr-study.zip', { type: 'application/zip' }));
      return transfer;
    }, Buffer.from(zip).toString('base64'));
    await zone.dispatchEvent('dragenter', { dataTransfer });
    await expect(zone).toContainText('Drop to open');
    await zone.dispatchEvent('drop', { dataTransfer });
    await expect(dialog).toBeHidden();
    await expect(page.getByRole('progressbar')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Import report (28 files not loaded)' })).toBeVisible();
  });

  test('plays a series in cine mode, looping, at a chosen speed', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openStudyRow(page, 'PHANTOM, ALPHA');
    await page.getByRole('button', { name: seriesButton('Axial 2.5 mm') }).click();
    await expectSeriesShown(page, 'Axial 2.5 mm');

    // The Cine button opens floating controls over the image; nothing plays until Play.
    const cine = page.getByRole('toolbar', { name: 'Image tools' }).getByRole('button', { name: /^Cine mode/ });
    const controls = page.getByRole('group', { name: 'Cine controls' });
    await expect(controls).toHaveCount(0);
    await cine.click();
    await expect(cine).toHaveAttribute('aria-pressed', 'true');
    await expect(controls).toBeVisible();
    await expect(overlay(page)).toContainText('Im 1 / 48');
    await controls.getByRole('slider', { name: 'Cine speed' }).fill('30');
    await expect(controls).toContainText('30');
    await controls.getByRole('button', { name: 'Play' }).click();
    // It advances on its own and wraps from the last image to the first.
    await expect(overlay(page)).not.toContainText('Im 1 / 48');
    await page.keyboard.press('End');
    // Sampled, since the first image is on screen for only a frame: the index must drop at some point.
    let previous = 0;
    await expect
      .poll(
        async () => {
          const now = Number((await overlay(page).innerText()).match(/Im (\d+) \/ 48/)?.[1] ?? previous);
          const wrapped = now < previous;
          previous = now;
          return wrapped;
        },
        { timeout: 10_000, intervals: [50] },
      )
      .toBe(true);

    // Space pauses it; the image then holds still.
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('Space');
    await expect(controls.getByRole('button', { name: 'Play' })).toBeVisible();
    const held = await overlay(page).innerText();
    await page.waitForTimeout(500);
    expect(await overlay(page).innerText()).toBe(held);

    // Step buttons move one image; Close hides the controls.
    await controls.getByRole('button', { name: 'Next image' }).click();
    await expect(overlay(page)).not.toContainText(held.match(/Im \d+ \/ 48/)![0]);
    await controls.getByRole('button', { name: 'Close cine controls' }).click();
    await expect(controls).toHaveCount(0);
    await expect(cine).toHaveAttribute('aria-pressed', 'false');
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

    // Stack Scroll has the left button to begin with: dragging down moves forward through the stack.
    await page.keyboard.press('Home');
    await expect(counter(page)).toHaveText(/1 \/ 48/);
    const tools = page.getByRole('toolbar', { name: 'Image tools' });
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
    // Stack Scroll has the left button until Window/Level is chosen.
    await expect(tools.getByRole('button', { name: 'Stack scroll (S)' })).toHaveAttribute('aria-pressed', 'true');
    await tools.getByRole('button', { name: 'Window/Level (W)' }).click();
    await expect(tools.getByRole('button', { name: 'Window/Level (W)' })).toHaveAttribute('aria-pressed', 'true');
    await expect(tools.getByRole('button', { name: 'Stack scroll (S)' })).toHaveAttribute('aria-pressed', 'false');
    await dragOnViewport(page, { dx: 0, dy: 0 }, { dx: 80, dy: 40 });
    await expect.poll(() => windowLevel(page)).not.toBe('W 1500 L -600');

    await tools.getByRole('button', { name: 'Zoom (Z)' }).click();
    await expect(tools.getByRole('button', { name: 'Zoom (Z)' })).toHaveAttribute('aria-pressed', 'true');
    await expect(tools.getByRole('button', { name: 'Window/Level (W)' })).toHaveAttribute('aria-pressed', 'false');
    await dragOnViewport(page, { dx: 0, dy: 0 }, { dx: 0, dy: 100 });
    await expect(overlay(page)).not.toContainText('Zoom 100%');

    // A second click turns the tool off and hands the left button back to Stack Scroll.
    await tools.getByRole('button', { name: 'Zoom (Z)' }).click();
    await expect(tools.getByRole('button', { name: 'Zoom (Z)' })).toHaveAttribute('aria-pressed', 'false');
    await expect(tools.getByRole('button', { name: 'Stack scroll (S)' })).toHaveAttribute('aria-pressed', 'true');

    await page.keyboard.press('i');
    await expect(overlay(page)).toContainText('INV');
    await expect(tools.getByRole('button', { name: 'Invert (I)' })).toHaveAttribute('aria-pressed', 'true');

    await tools.getByRole('button', { name: 'Reset view (R)' }).click();
    await expect(overlay(page)).toContainText('W 1500 L -600');
    await expect(overlay(page)).toContainText('Zoom 100%');
    await expect(overlay(page)).not.toContainText('INV');
  });

  test('measures length, angle, an ROI and a pointer HU value, lists and deletes measurements', async ({ page }) => {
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

    // Pointer HU: a click reads one pixel; the loupe magnifies around the mouse.
    const loupe = page.getByTestId('probe-loupe');
    await expect(loupe).toHaveCount(0);
    await page.keyboard.press('h');
    await expect(page.getByRole('button', { name: 'Pointer HU (pixel value) (H)' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(loupe).toBeVisible();
    // Clear of the other measurements and their labels.
    const probe = await viewportPoint(page, 0, 100);
    await page.mouse.click(probe.x, probe.y);
    await expect(list.getByText(/^-?\d+\.\d HU$/)).toBeVisible();
    await expect(list.getByText(/^Pixel \(\d+, \d+\)$/)).toBeVisible();
    await expect(page.getByRole('button', { name: /^Measurements in this study: 4\./ })).toBeVisible();
    await expect(measurements).toHaveText(/Measurements\s*4/);

    // Measurements stay with their image.
    await page.keyboard.press('ArrowDown');
    await expect(measurements).toHaveText(/Measurements\s*0/);
    await expect(panel.getByText('4 more measurements on other images in this series.')).toBeVisible();
    await page.keyboard.press('ArrowUp');
    await expect(measurements).toHaveText(/Measurements\s*4/);

    await panel.getByRole('button', { name: /Angle\s*90\.0°/ }).click();
    await page.keyboard.press('Delete');
    await expect(measurements).toHaveText(/Measurements\s*3/);

    // Erase: clicking on a measurement deletes it; clicking empty image does nothing.
    const erase = page.getByRole('button', { name: 'Erase measurement (X)' });
    await erase.click();
    await expect(erase).toHaveAttribute('aria-pressed', 'true');
    // Its own eraser cursor, on the image canvas too, in place of Cornerstone's tool cursor.
    const canvasCursor = () => viewport(page).locator('canvas').first().evaluate((el) => getComputedStyle(el).cursor);
    await expect.poll(canvasCursor).toContain('data:image/svg+xml');
    const empty = await viewportPoint(page, 150, -60);
    await page.mouse.click(empty.x, empty.y);
    await expect(measurements).toHaveText(/Measurements\s*3/);
    // On the length line, drawn from (-120, -150) to (120, -150).
    const onLine = await viewportPoint(page, 0, -150);
    await page.mouse.click(onLine.x, onLine.y);
    await expect(measurements).toHaveText(/Measurements\s*2/);
    await expect(list.getByText(/^\d+\.\d mm$/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Measurements in this study: 2\./ })).toBeVisible();
    await page.keyboard.press('x');
    await expect(erase).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(canvasCursor).not.toContain('data:image/svg+xml');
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

  test('splits the viewer into a layout of panes', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openStudyRow(page, 'PHANTOM, ALPHA');
    await expectSeriesShown(page, 'Scout');
    const panes = page.getByTestId('viewport-pane');
    await expect(panes).toHaveCount(1);

    // A preset: the new pane takes the study's other series.
    const layoutButton = page.getByRole('button', { name: /^Layout: / });
    await layoutButton.click();
    const picker = page.getByRole('dialog', { name: 'Viewport layout' });
    await picker.getByRole('group', { name: 'Default layouts' }).getByRole('button', { name: '1 row by 2 columns' }).click();
    await expect(picker).toHaveCount(0);
    await expect(panes).toHaveCount(2);
    await expect(panes.nth(0).getByTestId('viewport-overlay')).toContainText('Scout');
    await expect(panes.nth(1).getByTestId('viewport-overlay')).toContainText('Axial 2.5 mm');
    await expect(layoutButton).toHaveAccessibleName('Layout: 1×2');

    // Clicking a pane makes it the one the keyboard acts on.
    const second = panes.nth(1);
    await second.click();
    await expect(second).toHaveAttribute('data-active', 'true');
    await page.keyboard.press('PageDown');
    await expect(second.getByTestId('viewport-overlay')).toContainText('Im 11 /');
    await expect(panes.nth(0).getByTestId('viewport-overlay')).toContainText('Im 1 / 1');

    // The custom grid: a third pane stays empty until a series is dropped on it.
    await layoutButton.click();
    await picker.getByRole('group', { name: 'Custom layout' }).getByRole('button', { name: '1 row by 3 columns' }).click();
    await expect(panes).toHaveCount(3);
    await expect(panes.nth(2)).toContainText('No series in this viewport.');
    await page.getByRole('button', { name: seriesButton('Scout') }).dragTo(panes.nth(2));
    await expect(panes.nth(2).getByTestId('viewport-overlay')).toContainText('Scout');
    await expect(panes.nth(2)).toHaveAttribute('data-active', 'true');

    // Back to one pane: it keeps its image.
    await layoutButton.click();
    await picker.getByRole('button', { name: '1 row by 1 column' }).first().click();
    await expect(panes).toHaveCount(1);
    await expectSeriesShown(page, 'Scout');
  });

  test('reconstructs axial, sagittal and coronal planes with MPR, linked by crosshairs', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openStudyRow(page, 'PHANTOM, ALPHA');
    await expectSeriesShown(page, 'Scout');
    const tools = page.getByRole('toolbar', { name: 'Image tools' });

    // A single image cannot be reconstructed: the button says why.
    const mpr = tools.getByRole('button', { name: /^MPR \(M\)/ });
    await expect(mpr).toHaveAttribute('aria-disabled', 'true');
    await expect(mpr).toHaveAccessibleName(/MPR needs at least 5 slices; this series has 1\./);

    await page.getByRole('button', { name: seriesButton('Axial 2.5 mm') }).click();
    await expectSeriesShown(page, 'Axial 2.5 mm');
    await expect(mpr).toBeEnabled();
    await mpr.click();
    await expect(mpr).toHaveAttribute('aria-pressed', 'true');

    const plane = (name: string) => page.getByRole('group', { name: new RegExp(`^${name} plane`) });
    const counter = (name: string) => page.getByTestId(`mpr-counter-${name}`);
    await expect(page.getByRole('status').filter({ hasText: 'Building the 3D volume' })).toHaveCount(0, { timeout: 30_000 });
    await expect(page.getByTestId('mpr-pane')).toHaveCount(3);
    // 48 axial slices; the 256 × 256 matrix gives 256 sagittal and coronal slices.
    await expect(counter('axial')).toHaveText(/\/ 48 slices/);
    await expect(counter('sagittal')).toHaveText(/\/ 256 slices/);
    await expect(counter('coronal')).toHaveText(/\/ 256 slices/);
    await expect(plane('Sagittal').getByTestId('mpr-overlay')).toContainText(/Sagittal.*W 1500 L -600/s);

    // Each plane shows reconstructed anatomy, not an empty frame.
    for (const name of ['axial', 'sagittal', 'coronal']) {
      const shot = await page.getByTestId(`mpr-viewport-${name}`).screenshot();
      const { channels } = await sharp(shot).stats();
      expect(channels[0]!.mean, `${name} plane brightness`).toBeGreaterThan(20);
    }

    // Crosshairs: in each plane, two short reference lines (not across the pane) and a "+" at the centre.
    for (const name of ['axial', 'sagittal', 'coronal']) {
      const pane = page.getByTestId(`mpr-viewport-${name}`);
      const width = (await pane.boundingBox())!.width;
      const lines = await pane.locator('svg line').evaluateAll((els) =>
        els.map((e) => {
          const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map((a) => Number(e.getAttribute(a)));
          return { stroke: e.getAttribute('stroke'), length: Math.hypot(x2! - x1!, y2! - y1!) };
        }),
      );
      expect(lines.filter((l) => l.stroke === 'rgb(34, 211, 238)'), `${name} centre mark`).toHaveLength(2);
      const references = lines.filter((l) => l.stroke !== 'rgb(34, 211, 238)');
      expect(references, `${name} reference lines`).toHaveLength(2);
      for (const line of references) expect(line.length).toBeLessThan(width * 0.5);
    }

    // Orientation labels follow the radiological convention for each plane.
    const labels = async (name: string) => (await plane(name).getByTestId('mpr-overlay').innerText()).replace(/\s+/g, ' ');
    expect(await labels('Sagittal')).toMatch(/\bH\b.*\bF\b.*\bA\b.*\bP\b/);
    expect(await labels('Coronal')).toMatch(/\bH\b.*\bF\b.*\bR\b.*\bL\b/);

    // Measuring is not available on reformatted planes.
    const length = tools.getByRole('button', { name: /^Length measurement \(L\)/ });
    await expect(length).toHaveAttribute('aria-disabled', 'true');
    await expect(length).toHaveAccessibleName(/Not available in MPR/);

    // Cornerstone holds each click for 400 ms to tell it from a double click, and
    // only then hands it to the tool on the left button. Switching tools sooner
    // than that would give the held click to the new tool (a Crosshairs jump to
    // where the last click was). People do not click and switch that fast.
    const waitOutDoubleClick = () => page.waitForTimeout(450);

    // Keys act on the plane clicked last.
    await plane('Coronal').click({ position: { x: 20, y: 200 } });
    await expect(plane('Coronal')).toHaveAttribute('data-active', 'true');
    const coronalBefore = await counter('coronal').innerText();
    await page.keyboard.press('PageDown');
    await expect(counter('coronal')).not.toHaveText(coronalBefore);
    await waitOutDoubleClick();

    // Crosshairs: a click in the axial plane moves the sagittal and coronal planes to that point.
    await page.keyboard.press('c');
    await expect(tools.getByRole('button', { name: /^Crosshairs/ })).toHaveAttribute('aria-pressed', 'true');
    const axialBefore = await counter('axial').innerText();
    const sagittalBefore = await counter('sagittal').innerText();
    const coronalNow = await counter('coronal').innerText();
    const axial = (await page.getByTestId('mpr-viewport-axial').boundingBox())!;
    await page.mouse.click(axial.x + axial.width * 0.3, axial.y + axial.height * 0.7);
    await expect(counter('sagittal')).not.toHaveText(sagittalBefore);
    await expect(counter('coronal')).not.toHaveText(coronalNow);
    await expect(counter('axial')).toHaveText(axialBefore);

    // Window/level is shared by the three planes.
    await waitOutDoubleClick();
    await page.keyboard.press('w');
    const coronal = (await page.getByTestId('mpr-viewport-coronal').boundingBox())!;
    // Away from the reference lines, which Crosshairs would otherwise pick up and drag.
    const from = { x: coronal.x + coronal.width * 0.75, y: coronal.y + coronal.height * 0.25 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + 60, from.y, { steps: 6 });
    await page.mouse.up();
    const windowLevelOf = async (name: string) =>
      (await plane(name).getByTestId('mpr-overlay').innerText()).match(/W -?\d+ L -?\d+/)?.[0];
    await expect.poll(() => windowLevelOf('Coronal')).not.toBe('W 1500 L -600');
    const changed = await windowLevelOf('Coronal');
    await expect.poll(() => windowLevelOf('Axial')).toBe(changed);
    await expect.poll(() => windowLevelOf('Sagittal')).toBe(changed);

    // M closes MPR: the pane shows its series as before.
    await page.keyboard.press('m');
    await expect(page.getByTestId('mpr-pane')).toHaveCount(0);
    await expect(mpr).toHaveAttribute('aria-pressed', 'false');
    await expectSeriesShown(page, 'Axial 2.5 mm');
  });

  test('removes one study from the list after confirming', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, SAMPLE_DATA, { folder: true });
    await expect(page.getByText('3 studies')).toBeVisible();

    // Cancel keeps the study, and the click does not open it.
    await page.getByRole('button', { name: /^Remove study PHANTOM, BETA/ }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await expect(studyRow(page, 'PHANTOM, BETA')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Study list' })).toBeVisible();

    await page.getByRole('button', { name: /^Remove study PHANTOM, BETA/ }).click();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(studyRow(page, 'PHANTOM, BETA')).toHaveCount(0);
    await expect(page.getByText('2 studies')).toBeVisible();

    // The others still open and display.
    await openStudyRow(page, 'PHANTOM, ALPHA');
    await expectSeriesShown(page, 'Scout');
  });

  test('closes everything and returns to the study list', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-mr'));
    await openStudyRow(page, 'PHANTOM, BETA');
    await expectSeriesShown(page, 'T1 axial');
    // Closing lives on the study list; the viewer toolbar has no Close button.
    await expect(page.getByRole('button', { name: 'Close all images' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Back to the study list' }).click();
    await page.getByRole('button', { name: 'Close all images' }).click();
    await expect(page.getByRole('heading', { name: 'Study list' })).toBeVisible();
    await expect(studyRow(page, 'PHANTOM, BETA')).toHaveCount(0);
    await expect(page.getByRole('complementary', { name: 'Studies and series' })).toHaveCount(0);
  });
});
