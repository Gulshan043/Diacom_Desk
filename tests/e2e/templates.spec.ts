import { expect, test, type Page } from '@playwright/test';
import { openApp, signUp } from './helpers';

/**
 * Report templates: the list, the template form and the Document Editor,
 * against the test server's throwaway MongoDB. The editor draws pages on a
 * canvas, so what was typed is checked in the saved template (its SFDT).
 */

const sfdt = (...lines: string[]) =>
  JSON.stringify({ sections: [{ blocks: lines.map((text) => ({ inlines: [{ text }] })) }] });

interface Saved {
  id: string;
  version: number;
  title: string;
  content: string;
}

async function apiCreate(page: Page, body: Record<string, unknown>): Promise<Saved> {
  const response = await page.request.post('/api/templates', { data: body });
  expect(response.status(), await response.text()).toBe(201);
  return ((await response.json()) as { template: Saved }).template;
}

async function apiGet(page: Page, id: string): Promise<Saved> {
  const response = await page.request.get(`/api/templates/${id}`);
  expect(response.status()).toBe(200);
  return ((await response.json()) as { template: Saved }).template;
}

async function apiList(page: Page): Promise<(Saved & { name: string })[]> {
  const response = await page.request.get('/api/templates');
  return ((await response.json()) as { templates: (Saved & { name: string })[] }).templates;
}

const openTemplates = async (page: Page) => page.getByRole('button', { name: 'Templates', exact: true }).click();
const editorCanvas = (page: Page) => page.locator('.word-editor .e-documenteditor').first();
const editorRibbonTabs = (page: Page) => page.locator('.word-editor').getByRole('tab');
/** The save state in the editor's status bar. */
const editorSaveState = (page: Page) => page.locator('.word-editor-status').getByRole('status');
const toast = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });
// Filtered: Next.js's route announcer is an (empty) alert too.
const alert = (page: Page, text: string) => page.getByRole('alert').filter({ hasText: text });

test.describe('Report templates', () => {
  // Under the production CSP, with nothing loaded from or sent to other origins (Syncfusion's telemetry is off).
  let problems: string[];
  test.beforeEach(async ({ page, baseURL }) => {
    problems = [];
    const origin = new URL(baseURL!).origin;
    page.on('pageerror', (error) => problems.push(`Page error: ${error.message}`));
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

  test('asks signed-out users to sign in', async ({ page }) => {
    await openApp(page);
    await openTemplates(page);
    await expect(page.getByRole('heading', { name: 'Sign in to use report templates' })).toBeVisible();
    await page.getByRole('main').getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('dialog', { name: 'Welcome back' })).toBeVisible();
  });

  test('creates a master, and a report template that starts from it', async ({ page }) => {
    await signUp(page);
    await openApp(page);
    await openTemplates(page);
    await expect(page.getByRole('heading', { name: 'No templates yet' })).toBeVisible();

    // Required fields are reported before anything is sent.
    await page.getByRole('button', { name: 'New template' }).first().click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(alert(page, 'Please check the highlighted fields.')).toBeVisible();
    await expect(page.getByText('Choose the modality.')).toBeVisible();
    await expect(page.getByText('Enter the template name.')).toBeVisible();

    await page.getByLabel('Template Type').selectOption('Master');
    await page.getByLabel('Modality').selectOption('MR');
    await page.getByLabel('Body Part').fill('all');
    await page.getByLabel('Template Name').fill('RadPICSAI Master Template');
    await editorCanvas(page).waitFor({ timeout: 60_000 });
    // The editor's ribbon: File, then the Home Tools, Insert and View tabs only.
    await expect(editorRibbonTabs(page)).toHaveText(['Home Tools', 'Insert', 'View']);
    await expect(editorSaveState(page)).toHaveText('Not saved');
    await editorCanvas(page).click({ position: { x: 300, y: 120 } });
    await page.keyboard.type('CITY IMAGING CENTRE ');
    // A field from the menu, filled with the study's value when a report starts from the template.
    await page.getByLabel('Insert field').selectOption({ label: 'Patient name' });
    await expect(page.getByText('Unsaved changes')).toBeVisible();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(toast(page, 'Template created.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit' })).toBeVisible();
    await expect(editorSaveState(page)).toHaveText('Saved');
    await expect(page.getByRole('button', { name: 'Save template' })).toBeDisabled();

    // A report template on it starts from the master's document.
    await page.getByRole('button', { name: 'All templates' }).click();
    await page.getByRole('button', { name: 'New template' }).first().click();
    await page.getByLabel('Modality').selectOption('MR');
    await page.getByLabel('Body Part').fill('abdomen');
    await page.getByLabel('Template Name').fill('MRI Abdomen');
    await page.getByLabel('Template Title').fill('MRI REPORT - ABDOMEN & PELVIS WITH MRCP');
    await editorCanvas(page).waitFor();
    await page.getByLabel('Master Template').selectOption({ label: 'RadPICSAI Master Template' });
    await expect(page.getByText('Started from the master template "RadPICSAI Master Template".')).toBeVisible();
    // Saved from the editor's status bar this time.
    await page.getByRole('button', { name: 'Save template' }).click();
    await expect(toast(page, 'Template created.')).toBeVisible();

    const saved = await apiList(page);
    const report = saved.find((t) => t.name === 'MRI Abdomen')!;
    const reportContent = (await apiGet(page, report.id)).content;
    expect(reportContent).toContain('CITY IMAGING CENTRE');
    expect(reportContent).toContain('{{PatientName}}');

    // The list, with its filters.
    await page.getByRole('button', { name: 'All templates' }).click();
    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText('RadPICSAI Master Template');
    await page.getByLabel('Template type').selectOption('Master');
    await expect(rows).toHaveCount(1);
    await page.getByLabel('Template type').selectOption('');
    await page.getByRole('searchbox', { name: 'Search templates' }).fill('abdomen pelvis');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('MRI Abdomen');
  });

  test('opens read-only, saves edits, refuses a stale save, duplicates and deletes', async ({ page }) => {
    await signUp(page);
    const master = await apiCreate(page, {
      type: 'Master',
      modality: 'CT',
      bodyPart: 'all',
      name: 'Letterhead',
      content: sfdt('LETTERHEAD'),
    });
    const report = await apiCreate(page, {
      type: 'Report',
      modality: 'CT',
      bodyPart: 'chest',
      masterTemplateId: master.id,
      name: 'CT Chest',
      title: 'CT CHEST',
      content: sfdt('LETTERHEAD', 'FINDINGS:'),
    });
    await openApp(page);
    await openTemplates(page);
    await page.getByRole('button', { name: 'CT Chest' }).click();

    // Read-only until Edit.
    const title = page.getByLabel('Template Title');
    await expect(title).toHaveValue('CT CHEST');
    await expect(title).toBeDisabled();
    await expect(page.getByText('Read only. Choose Edit to change it.')).toBeVisible();
    await page.getByRole('button', { name: 'Edit' }).click();
    await expect(title).toBeEnabled();

    // Leaving with changes asks first.
    await title.fill('CT THORAX');
    await page.getByRole('button', { name: 'All templates' }).click();
    const discard = page.getByRole('dialog', { name: 'Discard your changes?' });
    await expect(discard).toBeVisible();
    await discard.getByRole('button', { name: 'Keep editing' }).click();
    await expect(discard).toBeHidden();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(toast(page, 'Template saved.')).toBeVisible();
    expect(await apiGet(page, report.id)).toMatchObject({ title: 'CT THORAX', version: 2 });

    // Someone else saves meanwhile: this save is refused, and their version can be reloaded.
    const theirs = { type: 'Report', modality: 'CT', bodyPart: 'chest', masterTemplateId: master.id, name: 'CT Chest' };
    const put = await page.request.put(`/api/templates/${report.id}`, {
      data: { ...theirs, title: 'THEIR TITLE', content: sfdt('THEIRS'), version: 2 },
    });
    expect(put.status()).toBe(200);
    await page.getByRole('button', { name: 'Edit' }).click();
    await title.fill('MY TITLE');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(alert(page, 'Someone saved this template after you opened it.')).toBeVisible();
    await page.getByRole('button', { name: 'Reload their version' }).click();
    await expect(title).toHaveValue('THEIR TITLE');
    await expect(title).toBeDisabled();

    // Duplicate: a new template with the same settings and document.
    await page.getByRole('button', { name: 'Duplicate' }).click();
    await expect(page.getByLabel('Template Name')).toHaveValue('CT Chest (copy)');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(toast(page, 'Template created.')).toBeVisible();
    const copy = (await apiList(page)).find((t) => t.name === 'CT Chest (copy)')!;
    expect((await apiGet(page, copy.id)).content).toContain('THEIRS');

    // Delete, after confirming.
    await page.getByRole('button', { name: 'Delete' }).click();
    const confirmDelete = page.getByRole('dialog', { name: 'Delete this template?' });
    await confirmDelete.getByRole('button', { name: 'Delete template' }).click();
    await expect(toast(page, 'Template deleted.')).toBeVisible();
    await expect(page.locator('tbody tr')).toHaveCount(2);

    // A master that report templates use is kept.
    await page.getByRole('button', { name: 'Letterhead' }).click();
    await page.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog', { name: 'Delete this template?' }).getByRole('button', { name: 'Delete template' }).click();
    await expect(alert(page, 'report template uses this master')).toBeVisible();
  });
});
