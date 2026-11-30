import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { writeZip } from '../support/zipWriter';
import {
  chooseFiles,
  expectSeriesShown,
  newAccount,
  openApp,
  openStudyRow,
  sampleFiles,
  signInWith,
  signUp,
  studyRow,
} from './helpers';

/**
 * The saved library: a signed-in user's studies survive a reload, and their
 * images are read again from the original files. Each test signs up a new
 * user first (remembering is for signed-in users).
 *
 * The browser's native pickers cannot be operated from Playwright, so these
 * tests stand in pickers that return real File System Access handles from
 * the origin private file system (OPFS), where the test writes the phantom
 * files first. The permission check of those handles is replaced too, so
 * "the browser needs permission again" can be simulated. Everything else
 * (import, IndexedDB, restore, reading through handles, Reconnect, Relink)
 * is the app as it runs.
 */

const MR = sampleFiles('phantom-mr');
const PATIENT = 'PHANTOM, BETA';

/** Pickers and permissions backed by OPFS, configured through storage so they survive reloads. */
async function standInPickers(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const opfs = () => navigator.storage.getDirectory();
    const w = window as unknown as Record<string, unknown>;
    w.showDirectoryPicker = async () => (await opfs()).getDirectoryHandle(localStorage.getItem('test-pick-dir') ?? 'picked');
    w.showOpenFilePicker = async () => {
      const folder = await (await opfs()).getDirectoryHandle('picked-files');
      const names = JSON.parse(localStorage.getItem('test-pick-files') ?? '[]') as string[];
      return Promise.all(names.map((name) => folder.getFileHandle(name)));
    };
    // "prompt" until requestPermission, as after a browser restart.
    const proto = FileSystemHandle.prototype as unknown as Record<string, unknown>;
    proto.queryPermission = async () => sessionStorage.getItem('test-permission') ?? 'granted';
    proto.requestPermission = async () => {
      sessionStorage.setItem('test-permission', 'granted');
      return 'granted';
    };
  });
}

/** Writes files into a folder of the origin private file system. */
async function writeToOpfs(page: Page, folder: string, files: { name: string; data: Buffer }[]): Promise<void> {
  await page.evaluate(
    async ({ folder, files }) => {
      let dir = await navigator.storage.getDirectory();
      for (const part of folder.split('/')) dir = await dir.getDirectoryHandle(part, { create: true });
      for (const { name, base64 } of files) {
        const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
        const writable = await (await dir.getFileHandle(name, { create: true })).createWritable();
        await writable.write(bytes);
        await writable.close();
      }
    },
    { folder, files: files.map(({ name, data }) => ({ name, base64: data.toString('base64') })) },
  );
}

const mrFiles = () => MR.map((path) => ({ name: basename(path), data: readFileSync(path) }));

async function importPickedFolder(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Select folder', exact: true }).click();
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await expect(studyRow(page, PATIENT)).toContainText('24');
}

async function reload(page: Page, options: { fileSystemAccess?: boolean } = {}): Promise<void> {
  await openApp(page, { fileSystemAccess: options.fileSystemAccess ?? true });
}

const paneAlert = (page: Page) => page.locator('main [role="alert"]');

test.describe('saved library', () => {
  test('keeps a folder picked with File System Access across reloads and reads the original files again', async ({
    page,
  }) => {
    await signUp(page);
    await standInPickers(page);
    await openApp(page, { fileSystemAccess: true });
    await writeToOpfs(page, 'picked/MR', mrFiles());
    await importPickedFolder(page);
    await expect(page.getByRole('switch', { name: /Remember studies on this device/ })).toBeChecked();

    await reload(page);
    // Listed straight from the library: nothing was read or decoded yet.
    await expect(studyRow(page, PATIENT)).toContainText('24');
    await openStudyRow(page, PATIENT);
    await expectSeriesShown(page, 'T1 axial');
    await page.keyboard.press('End');
    await expect(page.getByTestId('viewport-overlay')).toContainText('Im 24 / 24');
    await expect(paneAlert(page)).toHaveCount(0);
  });

  test('asks to reconnect when the browser needs permission again', async ({ page }) => {
    await signUp(page);
    await standInPickers(page);
    await openApp(page, { fileSystemAccess: true });
    await writeToOpfs(page, 'picked/MR', mrFiles());
    await importPickedFolder(page);

    await page.evaluate(() => sessionStorage.setItem('test-permission', 'prompt'));
    await reload(page);
    await openStudyRow(page, PATIENT);
    await expect(paneAlert(page)).toContainText('needs your permission again to read “picked”');
    await page.getByRole('button', { name: 'Reconnect' }).click();
    await expectSeriesShown(page, 'T1 axial');
  });

  test('offers Relink when the folder was moved, and remembers the new place', async ({ page }) => {
    await signUp(page);
    await standInPickers(page);
    await openApp(page, { fileSystemAccess: true });
    await writeToOpfs(page, 'picked/MR', mrFiles());
    await importPickedFolder(page);

    // Move the folder: the same files under another name, the old one gone.
    await writeToOpfs(page, 'moved/MR', mrFiles());
    await page.evaluate(async () => (await navigator.storage.getDirectory()).removeEntry('picked', { recursive: true }));
    await page.evaluate(() => localStorage.setItem('test-pick-dir', 'moved'));

    await reload(page);
    await openStudyRow(page, PATIENT);
    await expect(paneAlert(page)).toContainText('could not be found');
    // The study metadata is never dropped because the files are missing.
    await page.getByRole('button', { name: 'Relink' }).click();
    await expectSeriesShown(page, 'T1 axial');

    await reload(page);
    await openStudyRow(page, PATIENT);
    await expectSeriesShown(page, 'T1 axial');
  });

  test('keeps a ZIP archive picked with File System Access, reading its entries in place', async ({ page }) => {
    await signUp(page);
    await standInPickers(page);
    await openApp(page, { fileSystemAccess: true });
    const zip = writeZip(mrFiles().map(({ name, data }) => ({ path: `MR/${name}`, data })));
    await writeToOpfs(page, 'picked-files', [{ name: 'mr-study.zip', data: Buffer.from(zip) }]);
    await page.evaluate(() => localStorage.setItem('test-pick-files', JSON.stringify(['mr-study.zip'])));
    await page.getByRole('button', { name: 'Select ZIP', exact: true }).click();
    await expect(page.getByRole('progressbar')).toHaveCount(0);
    await expect(studyRow(page, PATIENT)).toContainText('24');

    await reload(page);
    await openStudyRow(page, PATIENT);
    await expectSeriesShown(page, 'T1 axial');
    await page.keyboard.press('PageDown');
    await expect(page.getByTestId('viewport-overlay')).toContainText('Im 11 / 24');
  });

  test('lists studies opened from a file input after a reload, and relinks them when chosen again', async ({ page }) => {
    await signUp(page);
    await openApp(page);
    await chooseFiles(page, MR);
    await expect(studyRow(page, PATIENT)).toContainText('24');

    await openApp(page);
    await openStudyRow(page, PATIENT);
    await expect(paneAlert(page)).toContainText('cannot reopen it after a reload');
    await page.getByRole('button', { name: 'Choose files again' }).click();
    const dialog = page.getByRole('dialog', { name: 'Upload DICOM' });
    const chooser = page.waitForEvent('filechooser');
    await dialog.getByRole('button', { name: 'Select files' }).click();
    await (await chooser).setFiles(MR);
    await expectSeriesShown(page, 'T1 axial');
    // Relinked, not counted as duplicates: the viewer shows no import issues.
    await expect(page.getByRole('button', { name: /^Import report/ })).toHaveCount(0);
  });

  test('forgets the library when Remember studies is turned off, and on Remove study', async ({ page }) => {
    await signUp(page);
    await standInPickers(page);
    await openApp(page, { fileSystemAccess: true });
    await writeToOpfs(page, 'picked/MR', mrFiles());
    await importPickedFolder(page);

    await page.getByRole('button', { name: /^Remove study PHANTOM, BETA/ }).click();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await reload(page);
    await expect(page.getByText('No studies loaded yet')).toBeVisible();

    await importPickedFolder(page);
    await page.getByRole('switch', { name: /Remember studies on this device/ }).uncheck();
    await expect(page.getByText('Nothing is kept')).toBeVisible();
    // The open studies stay open until the reload.
    await expect(studyRow(page, PATIENT)).toBeVisible();
    await reload(page);
    await expect(page.getByText('No studies loaded yet')).toBeVisible();
    await expect(page.getByRole('switch', { name: /Remember studies on this device/ })).not.toBeChecked();
  });

  test("keeps nothing for signed-out users, and keeps each user's list apart", async ({ page }) => {
    await standInPickers(page);
    // Signed out: no Remember option, and nothing survives a reload.
    await openApp(page, { fileSystemAccess: true });
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
    await writeToOpfs(page, 'picked/MR', mrFiles());
    await importPickedFolder(page);
    await expect(page.getByRole('switch', { name: /Remember studies on this device/ })).toHaveCount(0);
    await reload(page);
    await expect(page.getByText('No studies loaded yet')).toBeVisible();

    // Alice keeps her list.
    const alice = await signUp(page, newAccount('Alice Example'));
    await reload(page);
    await importPickedFolder(page);
    await reload(page);
    await expect(studyRow(page, PATIENT)).toBeVisible();

    // Signing out closes her studies; Bob does not see them.
    await page.getByRole('button', { name: 'Account: Alice Example' }).click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page.getByText('No studies loaded yet')).toBeVisible();
    await signUp(page, newAccount('Bob Example'));
    await reload(page);
    await expect(page.getByRole('button', { name: 'Account: Bob Example' })).toBeVisible();
    await expect(page.getByText('No studies loaded yet')).toBeVisible();

    // Alice signs in again: her list is back.
    await signInWith(page, alice);
    await reload(page);
    await expect(page.getByRole('button', { name: 'Account: Alice Example' })).toBeVisible();
    await expect(studyRow(page, PATIENT)).toContainText('24');
  });
});
