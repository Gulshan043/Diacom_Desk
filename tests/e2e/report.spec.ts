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
  signUp,
  studyRow,
  viewport,
} from './helpers';

/**
 * The report panel, in the Document Editor. The editor draws its pages on a
 * canvas, so the document is read through the editor itself (Syncfusion
 * keeps the component on its element), as the draft is saved.
 */
const reportPanel = (page: Page) => page.getByRole('complementary', { name: 'Report' });
/** The template dropdown's open list (drawn in <body>, outside the panel). */
const templateList = (page: Page) => page.getByRole('listbox', { name: 'Report template' });

/** The report's document as SFDT, and the text of its runs. */
async function reportDocument(page: Page): Promise<{ sfdt: string; text: string }> {
  const sfdt = await reportPanel(page)
    .locator('.e-documenteditorcontainer')
    .evaluate((element) => {
      const host = element as unknown as { ej2_instances?: { documentEditor: { serialize(): string } }[] };
      return host.ej2_instances?.[0]?.documentEditor.serialize() ?? '';
    });
  const runs: string[] = [];
  JSON.parse(sfdt || '{}', (key, value: unknown) => {
    // Full and optimized SFDT name a run's text differently.
    if ((key === 'text' || key === 'tlp') && typeof value === 'string') runs.push(value);
    return value;
  });
  return { sfdt, text: runs.join('\n') };
}

/** The text in a document's page headers and footers (full or optimized SFDT). */
function headerFooterText(sfdt: string): string {
  const doc = JSON.parse(sfdt || '{}') as { sections?: object[]; sec?: object[] };
  const parts = (doc.sections ?? doc.sec ?? []).map((s) => {
    const section = s as { headersFooters?: object; hf?: object };
    return section.headersFooters ?? section.hf ?? {};
  });
  const runs: string[] = [];
  JSON.parse(JSON.stringify(parts), (key, value: unknown) => {
    if ((key === 'text' || key === 'tlp') && typeof value === 'string') runs.push(value);
    return value;
  });
  return runs.join('\n');
}

const waitForEditor = (page: Page) =>
  expect(reportPanel(page).locator('.e-documenteditor').first()).toBeVisible({ timeout: 60_000 });

const sfdt = (...lines: string[]) =>
  JSON.stringify({ sections: [{ blocks: lines.map((text) => ({ inlines: [{ text }] })) }] });

async function openPhantom(page: Page) {
  await chooseFiles(page, sampleFiles('phantom-ct'));
  await openStudyRow(page, 'PHANTOM, ALPHA');
  await page.getByRole('button', { name: seriesButton('Axial 2.5 mm') }).click();
  await expectSeriesShown(page, 'Axial 2.5 mm');
}

test.describe('Report editor', () => {
  // The editor must work under the production CSP, and load nothing from or send nothing to other origins.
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

  test('starts from a saved template with the study filled in, and takes key images and measurements', async ({ page }) => {
    await signUp(page);
    const master = await page.request.post('/api/templates', {
      data: {
        type: 'Master',
        name: 'Letterhead',
        header: sfdt('CITY IMAGING', 'Patient ID {{PatientID}}'),
        footer: sfdt('City Imaging footer'),
      },
    });
    const masterTemplateId = ((await master.json()) as { template: { id: string } }).template.id;
    for (const [modality, bodyPart, name, lines] of [
      ['CT', 'chest', 'CT Chest', ['Patient: {{PatientName}} ({{PatientID}})', 'Exam: {{Modality}} {{BodyPart}}', 'Reported by {{Doctor}}']],
      // One paragraph: the letterhead goes into a one-block report too.
      ['CT', 'abdomen', 'CT Abdomen', ['CT ABDOMEN']],
      ['MR', 'knee', 'MR Knee', ['MR KNEE']],
    ] as const) {
      const created = await page.request.post('/api/templates', {
        data: { type: 'Report', modality, bodyPart, masterTemplateId, name, content: sfdt(...lines) },
      });
      expect(created.status()).toBe(201);
    }
    await openApp(page);
    await openPhantom(page);

    // Closed by default; it opens on a blank report. The dropdown lists the templates for the study's
    // modality only (CT), the one for its body part (chest) first.
    await expect(reportPanel(page)).toHaveCount(0);
    // No report started yet: no draft marked on the Report button.
    await expect(page.getByTestId('report-draft-dot')).toHaveCount(0);
    await page.getByRole('button', { name: 'Write report', exact: true }).click();
    await waitForEditor(page);
    const templateSelect = reportPanel(page).getByRole('combobox', { name: 'Report template' });
    await expect(templateSelect).toHaveText('Select Template');
    await templateSelect.click();
    await expect(templateList(page).getByRole('option')).toHaveText(['Standard report', 'CT Chest', 'CT Abdomen']);
    await templateList(page).getByRole('option', { name: 'CT Chest' }).click();
    await expect(templateSelect).toHaveText('CT Chest');
    await expect.poll(async () => (await reportDocument(page)).text).toContain('Patient: PHANTOM, ALPHA (DD-0001)');
    const started = (await reportDocument(page)).text;
    expect(started).toContain('Exam: CT CHEST');
    expect(started).toContain('Reported by Test User');
    expect(started).not.toContain('{{');
    // The master's header and footer are the report's page header and footer, their fields filled too.
    const letterhead = headerFooterText((await reportDocument(page)).sfdt);
    expect(letterhead).toContain('CITY IMAGING');
    expect(letterhead).toContain('Patient ID DD-0001');
    expect(letterhead).toContain('City Imaging footer');
    const templateStatus = reportPanel(page).getByTestId('template-status');
    await expect(templateStatus).toHaveText('Template unchanged');

    // Unchanged, another template replaces it without asking; back to CT Chest the same way.
    await templateSelect.click();
    await templateList(page).getByRole('option', { name: 'CT Abdomen' }).click();
    await expect.poll(async () => (await reportDocument(page)).text).toContain('CT ABDOMEN');
    // The keyboard chooses too: the list opens at the current template, CT Abdomen, and Up goes to CT Chest.
    await templateSelect.focus();
    await templateSelect.press('Enter');
    await expect(templateList(page).getByRole('option', { selected: true })).toHaveText('CT Abdomen');
    await templateSelect.press('ArrowUp');
    await templateSelect.press('Enter');
    await expect.poll(async () => (await reportDocument(page)).text).toContain('Exam: CT CHEST');

    // Typing goes into the report, not to the viewer's shortcuts ("l" is Length, "e" Ellipse).
    await reportPanel(page).locator('.e-documenteditor').first().click({ position: { x: 200, y: 140 } });
    await page.keyboard.type('Lungs are clear.');
    await expect(page.getByRole('button', { name: /^Length measurement/ })).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(async () => (await reportDocument(page)).text).toContain('Lungs are clear.');
    await expect(templateStatus).toHaveText('Edited');

    // A measurement drawn on the image, then the measurements and the image on screen.
    await page.getByRole('button', { name: /^Length measurement/ }).click();
    await dragOnViewport(page, { dx: -80, dy: -60 }, { dx: 80, dy: -60 });
    // Measurements and Key image are buttons of the Insert tab.
    await reportPanel(page).getByRole('tab', { name: 'Insert' }).click();
    await reportPanel(page).getByRole('button', { name: 'Measurements', exact: true }).click();
    await expect
      .poll(async () => (await reportDocument(page)).text)
      .toMatch(/Measurements\n•  Length: \d+\.\d mm — Axial 2\.5 mm, image \d+/);
    await reportPanel(page).getByRole('button', { name: 'Key image', exact: true }).click();
    await expect.poll(async () => (await reportDocument(page)).sfdt).toContain('data:image/jpeg;base64,');
    expect((await reportDocument(page)).text).toMatch(/Key image: Axial 2\.5 mm, image \d+ of \d+/);
    await page.screenshot({ path: test.info().outputPath('report-editor.png') });

    // The page fills the panel's width, however narrow: narrowed, the page zooms out below
    // the 77% it opened at; widened past where it started, it zooms in.
    const zoom = async () => parseInt(await reportPanel(page).locator('.e-de-statusbar-zoom').innerText(), 10);
    const zoomBefore = await zoom();
    const dragWidthEdge = async (dx: number) => {
      const edge = (await page.getByRole('separator', { name: 'Report width' }).boundingBox())!;
      await page.mouse.move(edge.x + edge.width / 2, edge.y + edge.height / 2);
      await page.mouse.down();
      await page.mouse.move(edge.x + edge.width / 2 + dx, edge.y + edge.height / 2, { steps: 10 });
      await page.mouse.up();
    };
    await dragWidthEdge(280);
    await expect.poll(zoom).toBeLessThan(77);
    await dragWidthEdge(-430);
    await expect.poll(zoom).toBeGreaterThan(zoomBefore);

    // Hidden and shown again, then replaced by the metadata panel and back: the draft is still there.
    await page.getByRole('button', { name: 'Hide report' }).first().click();
    await expect(reportPanel(page)).toHaveCount(0);
    // Hidden, the Report button says there is a draft to carry on with; open, it does not.
    await expect(page.getByTestId('report-draft-dot')).toBeVisible();
    await page.getByRole('button', { name: 'Write report (draft kept)' }).click();
    await waitForEditor(page);
    await expect(page.getByTestId('report-draft-dot')).toHaveCount(0);
    await expect.poll(async () => (await reportDocument(page)).text).toContain('Lungs are clear.');
    await page.getByRole('button', { name: 'Show metadata panel' }).click();
    await expect(page.getByRole('complementary', { name: 'DICOM metadata' })).toBeVisible();
    await expect(reportPanel(page)).toHaveCount(0);

    // Back to the study list and into the study again: the draft is kept for the session, and the list says so.
    await page.getByRole('button', { name: 'Back to the study list' }).first().click();
    await expect(studyRow(page, 'PHANTOM, ALPHA')).toHaveAccessibleName(/ \(report draft kept\)$/);
    await expect(studyRow(page, 'PHANTOM, ALPHA').getByTestId('report-draft-badge')).toHaveText('Draft');
    await openStudyRow(page, 'PHANTOM, ALPHA');
    await page.getByRole('button', { name: 'Write report (draft kept)' }).click();
    await waitForEditor(page);
    await expect.poll(async () => (await reportDocument(page)).sfdt).toContain('data:image/jpeg;base64,');

    // The report's name is the patient's until changed.
    await expect(reportPanel(page).getByRole('textbox', { name: 'Report name' })).toHaveValue('PHANTOM, ALPHA');

    // Another template from the dropdown: after confirming, the draft goes and the standard report starts.
    await reportPanel(page).getByRole('combobox', { name: 'Report template' }).click();
    await templateList(page).getByRole('option', { name: 'Standard report' }).click();
    const confirm = page.getByRole('dialog', { name: 'Start the report over with this template?' });
    await confirm.getByRole('button', { name: 'Discard and start over' }).click();
    await waitForEditor(page);
    await expect.poll(async () => (await reportDocument(page)).text).toContain('Radiology report');
    const standard = (await reportDocument(page)).text;
    expect(standard).toContain('PHANTOM, ALPHA');
    expect(standard).toContain('CT examination. Series: Scout, Axial 2.5 mm.');
    expect(standard).not.toContain('Lungs are clear.');
  });

  test('offers the standard report to signed-out users', async ({ page }) => {
    await openApp(page);
    await openPhantom(page);
    await page.getByRole('button', { name: 'Write report' }).click();
    await waitForEditor(page);
    // Signed out, the dropdown offers the standard report only.
    const templateSelect = reportPanel(page).getByRole('combobox', { name: 'Report template' });
    await templateSelect.click();
    await expect(templateList(page).getByRole('option')).toHaveText(['Standard report']);
    // Escape closes the list unchanged; the keyboard opens it again and chooses.
    await page.keyboard.press('Escape');
    await expect(templateList(page)).toHaveCount(0);
    await expect(templateSelect).toBeFocused();
    await templateSelect.press('ArrowDown');
    await expect(templateList(page)).toBeVisible();
    await templateSelect.press('Enter');
    await expect(templateSelect).toHaveText('Standard report');
    await waitForEditor(page);
    await expect.poll(async () => (await reportDocument(page)).text).toContain('Radiology report');
    expect((await reportDocument(page)).text).toContain('Reported by — on');
    // The ribbon offers Home Tools, Insert and View; the status bar says where the draft is kept.
    await expect(reportPanel(page).getByRole('tab')).toHaveText(['Home Tools', 'Insert', 'View']);
    await expect(reportPanel(page).locator('.word-editor-status').getByRole('status')).toHaveText('Draft kept in this tab');

    // Closed unchanged, the standard report is still a draft: the Report button marks it.
    await reportPanel(page).getByRole('button', { name: 'Close report' }).click();
    await expect(reportPanel(page)).toHaveCount(0);
    await expect(page.getByTestId('report-draft-dot')).toBeVisible();
    // Written in, closed and discarded: no draft, so no mark, here or in the study list.
    await page.getByRole('button', { name: 'Write report (draft kept)' }).click();
    await waitForEditor(page);
    await reportPanel(page).locator('.e-documenteditor').first().click({ position: { x: 200, y: 140 } });
    await page.keyboard.type('No acute findings.');
    await expect.poll(async () => (await reportDocument(page)).text).toContain('No acute findings.');
    await reportPanel(page).getByRole('button', { name: 'Close report' }).click();
    await page.getByRole('dialog', { name: 'Close the report?' }).getByRole('button', { name: 'Discard', exact: true }).click();
    await expect(reportPanel(page)).toHaveCount(0);
    await expect(page.getByTestId('report-draft-dot')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Write report', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Back to the study list' }).first().click();
    await expect(studyRow(page, 'PHANTOM, ALPHA')).not.toHaveAccessibleName(/report draft kept/);
    await expect(page.getByTestId('report-draft-badge')).toHaveCount(0);
  });

  test('is resized by dragging its edge or with the keyboard, and keeps its width', async ({ page }) => {
    await openApp(page);
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await openStudyRow(page, 'PHANTOM, ALPHA');
    await page.getByRole('button', { name: 'Write report' }).click();
    await waitForEditor(page);

    const panel = reportPanel(page);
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

    // 45% of the 1440px window is 648px: the default is the least, 680px, room for the page at 77%.
    await expect.poll(width).toBe(680);
    const imageBefore = await imageWidth();

    // Dragged to the left, the panel widens and the image narrows by as much.
    await dragEdge(-200);
    await expect.poll(width).toBe(880);
    await expect(edge).toHaveAttribute('aria-valuenow', '880');
    await expect.poll(imageWidth).toBe(imageBefore - 200);
    expect(await page.evaluate(() => localStorage.getItem('dicom-desk:report-panel-width'))).toBe('880');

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
    await expect.poll(width).toBe(680);

    // The width is kept when the report is hidden and shown again.
    await dragEdge(-100);
    await expect.poll(width).toBe(780);
    await page.getByRole('button', { name: 'Hide report' }).first().click();
    await expect(panel).toHaveCount(0);
    await expect.poll(imageWidth).toBeGreaterThan(imageBefore);
    await page.getByRole('button', { name: 'Write report' }).click();
    await expect.poll(width).toBe(780);
  });
});
