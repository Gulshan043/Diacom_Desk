import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, type FileChooser, type Locator, type Page } from '@playwright/test';

/** Generated phantoms only (npm run samples); never the user's own studies in sample-data. */
export const SAMPLE_DATA = resolve('sample-data', 'synthetic');

export function sampleFiles(folder: string): string[] {
  const dir = join(SAMPLE_DATA, folder);
  return readdirSync(dir).map((name) => join(dir, name));
}

/**
 * Opens the app and waits for Cornerstone to report its renderer.
 *
 * The browser's native file pickers (File System Access API) cannot be driven
 * by Playwright, so by default they are hidden and the app falls back to file
 * inputs, which the tests fill through the file chooser. Persistence tests
 * pass `fileSystemAccess: true` and stand in their own pickers.
 */
export async function openApp(
  page: Page,
  { fileSystemAccess = false, signInPrompt = false } = {},
): Promise<void> {
  // The sign-in offer after an import would cover the page: tests skip it unless they are about it.
  if (!signInPrompt) {
    await page.addInitScript(() => sessionStorage.setItem('dicom-desk:sign-in-offered', '1'));
  }
  if (!fileSystemAccess) {
    await page.addInitScript(() => {
      for (const name of ['showOpenFilePicker', 'showDirectoryPicker']) {
        Object.defineProperty(window, name, { value: undefined, configurable: true, writable: true });
      }
    });
  }
  // Syncfusion's license banner (a key that does not cover the Document Editor) covers the top of the
  // window, toolbars included; closed whenever it appears, so tests pass with or without a full key.
  await page.addLocatorHandler(page.locator('.sf-license-validation-banner'), async (banner) => {
    await banner.locator('.sf-license-validation-close').click();
  });
  await page.goto('/app');
  await expect(page.getByRole('button', { name: /^Imaging engine: (GPU|CPU)/ })).toBeVisible();
}

export interface TestAccount {
  name: string;
  email: string;
  password: string;
}

let accountSequence = 0;

/** A new, unused account's details. */
export function newAccount(name = 'Test User'): TestAccount {
  return { name, email: `user-${Date.now()}-${++accountSequence}@example.test`, password: 'correct horse battery' };
}

/**
 * Creates an account through the API and signs it in: the session cookie lands
 * in the page's browser context. Call before openApp, which then sees it.
 */
export async function signUp(page: Page, account: TestAccount = newAccount()): Promise<TestAccount> {
  const response = await page.request.post('/api/auth/register', { data: account });
  expect(response.status(), await response.text()).toBe(201);
  return account;
}

/** Signs in through the API (the session cookie lands in the page's browser context). */
export async function signInWith(page: Page, account: TestAccount): Promise<void> {
  const response = await page.request.post('/api/auth/login', { data: account });
  expect(response.status(), await response.text()).toBe(200);
}

/** Opens the upload dialog from the viewer toolbar's Upload button. */
export async function openUploadDialog(page: Page): Promise<Locator> {
  await page.getByRole('button', { name: 'Upload', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Upload DICOM' });
  await expect(dialog).toBeVisible();
  return dialog;
}

/** The study list's "Add studies" section, with its Select files, Select folder and Select ZIP buttons. */
export const addStudies = (page: Page): Locator => page.getByRole('region', { name: 'Add studies' });

/** Uses the real file chooser behind the study list's "Select files", "Select folder" or "Select ZIP". */
export async function chooseFiles(
  page: Page,
  files: Parameters<FileChooser['setFiles']>[0],
  { folder = false, zip = false } = {},
): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await addStudies(page)
    .getByRole('button', { name: folder ? 'Select folder' : zip ? 'Select ZIP' : 'Select files' })
    .click();
  await (await chooser).setFiles(files);
  await expect(page.getByRole('progressbar')).toHaveCount(0);
}

/** A series card's accessible name: "<description>, series <n>, <modality>, <n> images". */
export const seriesButton = (description: string): RegExp =>
  new RegExp(`^${description.replace(/[.()]/g, (c) => `\\${c}`)},`);

/** A study in the list, matched by its patient name: a table row, or a card on phones. */
export const studyRow = (page: Page, patient: string): Locator => {
  const name = new RegExp(`^Open study: ${patient}`);
  return page.getByRole('row', { name }).or(page.getByRole('button', { name }));
};

/** Opens a study from the study list. */
export async function openStudyRow(page: Page, patient: string): Promise<void> {
  await studyRow(page, patient).click();
  // The first open loads the viewer's code chunk, which is slow on a busy machine
  // (e.g. while a dev server is compiling alongside the tests).
  await expect(viewport(page)).toBeVisible({ timeout: 45_000 });
}

export const viewport = (page: Page): Locator => page.getByTestId('stack-viewport');

/** The text overlay drawn over the viewport. */
export const overlay = (page: Page): Locator => page.getByTestId('viewport-overlay');

/** The slice scrollbar's announced position, "4 / 48". */
export const counter = (page: Page): Locator => page.getByTestId('slice-counter');

/** The slice scrollbar's track. */
export const sliceSlider = (page: Page): Locator => page.getByRole('slider', { name: 'Image in series' });

/** Waits until the viewport shows an image of the named series. */
export async function expectSeriesShown(page: Page, description: string): Promise<void> {
  await expect(overlay(page)).toContainText(description);
  await expect(page.locator('main [role="alert"]')).toHaveCount(0);
}

/** Centre of the viewport, plus an offset in CSS pixels. */
export async function viewportPoint(page: Page, dx = 0, dy = 0): Promise<{ x: number; y: number }> {
  const box = await viewport(page).boundingBox();
  if (!box) throw new Error('viewport not visible');
  return { x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 + dy };
}

export async function dragOnViewport(
  page: Page,
  from: { dx: number; dy: number },
  to: { dx: number; dy: number },
  button: 'left' | 'right' | 'middle' = 'left',
): Promise<void> {
  const a = await viewportPoint(page, from.dx, from.dy);
  const b = await viewportPoint(page, to.dx, to.dy);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down({ button });
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up({ button });
}

/** Reads "W 1500 L -600" from the overlay. */
export async function windowLevel(page: Page): Promise<string> {
  return ((await overlay(page).innerText()).match(/W -?\d+ L -?\d+/) ?? [''])[0];
}

type Point = { x: number; y: number };

/**
 * A touch gesture with one or more fingers, as real touch events (Chrome
 * DevTools Protocol; Playwright's touchscreen only taps). Each finger moves in
 * a straight line from its start to its end point.
 */
export async function touchDrag(page: Page, from: readonly Point[], to: readonly Point[], steps = 8): Promise<void> {
  const cdp = await page.context().newCDPSession(page);
  const at = (t: number) =>
    from.map((start, id) => {
      const end = to[id] ?? start;
      return { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t, id };
    });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i / steps) });
    await page.waitForTimeout(16);
  }
  // Fingers come to rest before they lift. Lifted while still moving, Chrome
  // reads the gesture as a fling and spends the next tap stopping it.
  await page.waitForTimeout(150);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(1) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await cdp.detach();
  // A person's next tap comes a moment later.
  await page.waitForTimeout(250);
}

/** A one-finger tap. */
export async function touchTap(page: Page, point: Point): Promise<void> {
  await touchDrag(page, [point], [point], 1);
}

/**
 * Fingers held on the screen, for checking what shows mid-gesture. `down` and
 * `move` take every finger touching at that moment (a second point in `down`
 * adds a finger); `lift` raises them all.
 */
export async function touchFingers(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove', points: readonly Point[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((point, id) => ({ ...point, id })) });
  return {
    down: (...points: Point[]) => send('touchStart', points),
    move: (...points: Point[]) => send('touchMove', points),
    lift: async () => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      await page.waitForTimeout(250);
    },
  };
}
