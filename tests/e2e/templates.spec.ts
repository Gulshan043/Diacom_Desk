import { expect, test, type Page } from '@playwright/test';
import { newAccount, openApp, signUp } from './helpers';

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
  header: string;
  footer: string;
  letterhead: { header: string; footer: string } | null;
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
/** The list's row of a template, by its name. Other users' masters are listed too. */
const listRow = (page: Page, name: string) =>
  page.locator('tbody tr').filter({ has: page.getByRole('button', { name, exact: true }) });
/** A card of the template page: the form, or one of the template's documents. */
const card = (page: Page, title: string) => page.getByRole('region', { name: title, exact: true });
/** Where a document is edited: the Template Content card, or a master's Header Body or Footer Body tab. */
const documentArea = (page: Page, title: string) =>
  title === 'Template Content' ? card(page, title) : page.getByRole('tabpanel', { name: title });
const editorCanvas = (page: Page, title = 'Template Content') => documentArea(page, title).locator('.e-documenteditor').first();
/** The ribbon's own tabs (the line also holds the page's controls, a master's document tabs among them). */
const editorRibbonTabs = (page: Page, title: string) => documentArea(page, title).locator('.e-tab-header').getByRole('tab');
/** The save state in a document's status bar. */
const editorSaveState = (page: Page, title: string) => documentArea(page, title).locator('.word-editor-status').getByRole('status');
const submit = (page: Page) => page.getByRole('button', { name: 'Submit' });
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
    // The page's title is in the app's header, with Studies and Templates, the page shown marked.
    await expect(page.getByRole('banner').getByRole('heading', { name: 'Report templates' })).toBeVisible();
    const pages = page.getByRole('navigation', { name: 'Pages' });
    await expect(pages.getByRole('button', { name: 'Templates' })).toHaveAttribute('aria-current', 'page');
    await expect(pages.getByRole('button', { name: 'Studies' })).not.toHaveAttribute('aria-current');

    // Required fields are reported before anything is sent.
    await page.getByRole('button', { name: 'New template' }).first().click();
    await expect(card(page, 'Add Template')).toBeVisible();
    await submit(page).click();
    await expect(alert(page, 'Please check the highlighted fields.')).toBeVisible();
    await expect(page.getByText('Choose the modality.')).toBeVisible();
    await expect(page.getByText('Enter the template name.')).toBeVisible();

    // A master: no modality, body part or master; a Header Body and a Footer Body instead of content.
    await page.getByRole('radiogroup', { name: 'Template Type' }).getByRole('radio', { name: 'Master' }).click();
    await expect(page.getByLabel('Modality')).toHaveCount(0);
    await expect(page.getByLabel(/^Master Template/)).toHaveCount(0);
    await expect(card(page, 'Template Content')).toHaveCount(0);

    // The details panel's width is adjustable: its edge, dragged or with the arrow keys.
    const edge = page.getByRole('separator', { name: 'Template details width' });
    await expect(edge).toHaveAttribute('aria-valuenow', '320');
    await edge.focus();
    await page.keyboard.press('ArrowRight');
    await expect(edge).toHaveAttribute('aria-valuenow', '352');
    await expect(card(page, 'Add Template')).toHaveJSProperty('offsetWidth', 352);

    // Clear empties the form, after asking, and keeps the type.
    await page.getByLabel('Template Name').fill('Mistake');
    await page.getByRole('button', { name: 'Clear', exact: true }).click();
    await page.getByRole('dialog', { name: 'Clear the template?' }).getByRole('button', { name: 'Clear' }).click();
    await expect(page.getByLabel('Template Name')).toHaveValue('');
    await expect(page.getByRole('radio', { name: 'Master' })).toBeChecked();

    await page.getByLabel('Template Name').fill('RadPICSAI Master Template');
    // One editor at a time, on the whole height: the header, then the footer on its tab.
    await editorCanvas(page, 'Header Body').waitFor({ timeout: 60_000 });
    await expect(page.getByRole('tabpanel', { name: 'Footer Body' })).toHaveCount(0);
    // The editor's ribbon: File, then the Home Tools, Insert and View tabs only.
    await expect(editorRibbonTabs(page, 'Header Body')).toHaveText(['Home Tools', 'Insert', 'View']);
    await expect(editorSaveState(page, 'Header Body')).toHaveText('Not saved');
    await editorCanvas(page, 'Header Body').click({ position: { x: 300, y: 120 } });
    await page.keyboard.type('CITY IMAGING CENTRE ');
    // A field from the menu, filled with the study's value when a report starts from the template.
    await page.getByLabel('Insert field into Header Body').selectOption({ label: 'Patient name' });
    // A Word file goes to the server to be converted (Syncfusion's Word Processor server, not run here: answered by
    // the test). This one is a letterhead with a page footer and no page header.
    let sentWordFile = '';
    await page.route('**/api/documents/import', async (route) => {
      sentWordFile = route.request().postData() ?? '';
      const footer = { blocks: [{ inlines: [{ text: 'Footer from Word' }] }] };
      await route.fulfill({
        json: { sfdt: JSON.stringify({ sections: [{ blocks: [{ inlines: [{ text: 'Letter body' }] }], headersFooters: { footer } }] }) },
      });
    });
    const wordChooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Import into the master template' }).filter({ visible: true }).click();
    await (await wordChooser).setFiles({ name: 'letterhead.docx', mimeType: 'application/octet-stream', buffer: Buffer.from('PK word') });
    expect(sentWordFile).toContain('filename="letterhead.docx"');
    // A master asks where the file goes: its own page header and footer are offered (and chosen) first.
    const importInto = page.getByRole('dialog', { name: 'Import “letterhead.docx” into' });
    await expect(importInto.getByRole('radio')).toHaveCount(3);
    await expect(importInto.getByRole('radio', { name: /^Header Body and Footer Body/ })).toBeChecked();
    await expect(importInto).toContainText('The file has no page header: Header Body stays as it is');
    await importInto.getByRole('button', { name: 'Import' }).click();
    await expect(toast(page, 'Imported letterhead.docx into Footer Body.')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Footer Body' }).filter({ visible: true })).toHaveAttribute('aria-selected', 'true');
    await editorCanvas(page, 'Footer Body').click({ position: { x: 300, y: 120 } });
    // After the imported text, in a paragraph of its own.
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Thank you for the referral.');
    await expect(page.getByText('Unsaved changes')).toBeVisible();
    await submit(page).click();
    await expect(toast(page, 'Template created.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Edit' })).toBeVisible();
    await expect(editorSaveState(page, 'Footer Body')).toHaveText('Saved');
    const savedMaster = (await apiList(page)).find((t) => t.name === 'RadPICSAI Master Template')!;
    const masterDocs = await apiGet(page, savedMaster.id);
    expect(masterDocs.header).toContain('CITY IMAGING CENTRE');
    expect(masterDocs.header).toContain('{{PatientName}}');
    expect(masterDocs.footer).toContain('Thank you for the referral.');
    expect(masterDocs.footer).toContain('Footer from Word');
    // The letter's body went nowhere, and the header typed before stayed.
    expect(masterDocs.footer).not.toContain('Letter body');
    expect(masterDocs.header).not.toContain('Letter body');

    // A report template on it: its own text; reports get the master's header and footer.
    await page.getByRole('button', { name: 'All templates' }).click();
    await page.getByRole('button', { name: 'New template' }).first().click();
    await page.getByLabel('Modality').selectOption('MR');
    await page.getByLabel('Body Part').fill('abdomen');
    await page.getByLabel('Template Name').fill('MRI Abdomen');
    await page.getByLabel('Template Title').fill('MRI REPORT - ABDOMEN & PELVIS WITH MRCP');
    await page.getByLabel(/^Master Template/).selectOption({ label: 'RadPICSAI Master Template' });
    await editorCanvas(page).click({ position: { x: 300, y: 120 } });
    await page.keyboard.type('Draft to replace');
    // Import replaces the document with a .txt (or .sfdt) file, after asking: the document has text.
    const chooser = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: 'Import into Template Content' }).click();
    await (await chooser).setFiles({
      name: 'mri-abdomen.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('FINDINGS:\r\nLiver is normal in size.'),
    });
    await page.getByRole('dialog', { name: 'Replace the Template Content?' }).getByRole('button', { name: 'Replace' }).click();
    await expect(toast(page, 'Imported mri-abdomen.txt into Template Content.')).toBeVisible();
    await submit(page).click();
    await expect(toast(page, 'Template created.')).toBeVisible();

    const saved = await apiList(page);
    const report = await apiGet(page, saved.find((t) => t.name === 'MRI Abdomen')!.id);
    expect(report.content).toContain('FINDINGS:');
    expect(report.content).toContain('Liver is normal in size.');
    expect(report.content).not.toContain('Draft to replace');
    expect(report.content).not.toContain('CITY IMAGING CENTRE');
    expect(report.letterhead?.header).toContain('CITY IMAGING CENTRE');
    expect(report.letterhead?.footer).toContain('Thank you for the referral.');

    // The list, with its filters.
    await page.getByRole('button', { name: 'All templates' }).click();
    await expect(listRow(page, 'RadPICSAI Master Template')).toHaveCount(1);
    await expect(listRow(page, 'MRI Abdomen')).toHaveCount(1);
    await page.getByLabel('Template type').selectOption('Master');
    await expect(listRow(page, 'MRI Abdomen')).toHaveCount(0);
    await expect(listRow(page, 'RadPICSAI Master Template')).toHaveCount(1);
    await page.getByLabel('Template type').selectOption('');
    await page.getByRole('searchbox', { name: 'Search templates' }).fill('abdomen pelvis');
    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('MRI Abdomen');
  });

  test('shows every user the masters, and report templates only to their creator', async ({ page }) => {
    // Another user's master, and a report template on it, generic or not.
    await signUp(page, newAccount('Other Doctor'));
    const theirMaster = await apiCreate(page, { type: 'Master', name: 'Other letterhead', header: sfdt('OTHER LETTERHEAD') });
    const theirs = { type: 'Report', modality: 'CT', masterTemplateId: theirMaster.id, content: sfdt('THEIRS') };
    await apiCreate(page, { ...theirs, bodyPart: 'chest', name: 'Other CT Chest' });
    await apiCreate(page, { ...theirs, bodyPart: 'brain', name: 'Other CT Brain', isGeneric: true });

    await signUp(page);
    await openApp(page);
    await openTemplates(page);
    await expect(listRow(page, 'Other letterhead')).toContainText('Read only');
    await expect(listRow(page, 'Other CT Chest')).toHaveCount(0);
    await expect(listRow(page, 'Other CT Brain')).toHaveCount(0);
    // A report template of one's own can be built on their master, and gets its letterhead.
    const mine = await apiCreate(page, { ...theirs, bodyPart: 'chest', name: 'My CT Chest' });
    expect(mine.letterhead?.header).toContain('OTHER LETTERHEAD');
  });

  test('opens read-only, saves edits, refuses a stale save, duplicates and deletes', async ({ page }) => {
    await signUp(page);
    const master = await apiCreate(page, { type: 'Master', name: 'Chest Letterhead', header: sfdt('LETTERHEAD') });
    const report = await apiCreate(page, {
      type: 'Report',
      modality: 'CT',
      bodyPart: 'chest',
      masterTemplateId: master.id,
      name: 'CT Chest',
      title: 'CT CHEST',
      content: sfdt('FINDINGS:'),
    });
    await openApp(page);
    await openTemplates(page);
    await page.getByRole('button', { name: 'CT Chest' }).click();

    // Read-only until Edit.
    const title = page.getByLabel('Template Title');
    await expect(title).toHaveValue('CT CHEST');
    await expect(title).toBeDisabled();
    await expect(page.getByText('Read only. Choose Edit to change it.').filter({ visible: true })).toBeVisible();
    await page.getByRole('button', { name: 'Edit' }).click();
    await expect(title).toBeEnabled();

    // Leaving with changes asks first.
    await title.fill('CT THORAX');
    await page.getByRole('button', { name: 'All templates' }).click();
    const discard = page.getByRole('dialog', { name: 'Discard your changes?' });
    await expect(discard).toBeVisible();
    await discard.getByRole('button', { name: 'Keep editing' }).click();
    await expect(discard).toBeHidden();
    await submit(page).click();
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
    await submit(page).click();
    await expect(alert(page, 'Someone saved this template after you opened it.')).toBeVisible();
    await page.getByRole('button', { name: 'Reload their version' }).click();
    await expect(title).toHaveValue('THEIR TITLE');
    await expect(title).toBeDisabled();

    // Duplicate: a new template with the same settings and document.
    await page.getByRole('button', { name: 'Duplicate' }).click();
    await expect(page.getByLabel('Template Name')).toHaveValue('CT Chest (copy)');
    await submit(page).click();
    await expect(toast(page, 'Template created.')).toBeVisible();
    const copy = (await apiList(page)).find((t) => t.name === 'CT Chest (copy)')!;
    expect((await apiGet(page, copy.id)).content).toContain('THEIRS');

    // Delete, after confirming.
    await page.getByRole('button', { name: 'Delete' }).click();
    const confirmDelete = page.getByRole('dialog', { name: 'Delete this template?' });
    await confirmDelete.getByRole('button', { name: 'Delete template' }).click();
    await expect(toast(page, 'Template deleted.')).toBeVisible();
    await expect(listRow(page, 'CT Chest (copy)')).toHaveCount(0);
    await expect(listRow(page, 'CT Chest')).toHaveCount(1);

    // A master that report templates use is kept.
    await page.getByRole('button', { name: 'Chest Letterhead', exact: true }).click();
    await page.getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog', { name: 'Delete this template?' }).getByRole('button', { name: 'Delete template' }).click();
    await expect(alert(page, 'report template uses this master')).toBeVisible();
  });
});
