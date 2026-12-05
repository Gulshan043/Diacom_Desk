import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  NOT_RECORDED,
  REPORT_FIELDS,
  fieldSearches,
  fieldToken,
  fillFields,
  resolveField,
  reportFieldValues,
  seriesNames,
  type ReportFieldValues,
} from '@/lib/report/fields';
import {
  REPORT_PANEL_MIN_WIDTH,
  REPORT_PANEL_RESERVED_WIDTH,
  clampReportPanelWidth,
  defaultReportPanelWidth,
  loadReportPanelWidth,
  maxReportPanelWidth,
} from '@/lib/report/panelWidth';
import { keyImageSfdt, measurementLine, measurementsSfdt, standardReport } from '@/lib/report/reportTemplate';
import { TEXT_WIDTH, paragraph, sfdtDocument, table, text } from '@/lib/report/sfdt';
import type { TemplateSummary } from '@/lib/templates/template';
import { rankTemplates } from '@/lib/templates/templateList';
import { useAuthStore } from '@/store/authStore';
import { useViewerStore } from '@/store/viewerStore';
import type { DicomStudy } from '@/types/dicom';
import { makeInstance } from '../support/instances';

// The capture needs Cornerstone and a canvas; these tests only cover what the service reads from the store.
vi.mock('@/services/viewerService', () => ({ capturePaneImage: () => null }));
const { measurementsForReport, reportFieldsForStudy, startReport } = await import('@/services/reportService');

const STUDY = '2.25.100';
const state = () => useViewerStore.getState();
const NOW = new Date('2026-12-01T10:00:00');

function study(over: Partial<DicomStudy> = {}): DicomStudy {
  return {
    studyInstanceUID: STUDY,
    patientName: 'Doe^Jane',
    patientID: 'PID-1',
    studyDate: '20260823',
    studyTime: '103932',
    studyDescription: 'LT KNEE',
    accessionNumber: null,
    modalities: ['MR'],
    series: [
      { seriesInstanceUID: 'S1', studyInstanceUID: STUDY, modality: 'MR', seriesDescription: 'Axial PD FS', seriesNumber: 3, instanceIds: [], sortMethod: 'position' },
      { seriesInstanceUID: 'S2', studyInstanceUID: STUDY, modality: 'MR', seriesDescription: null, seriesNumber: 8, instanceIds: [], sortMethod: 'position' },
    ],
    ...over,
  };
}

function loadStudy() {
  const instances = [0, 1, 2].map((i) =>
    makeInstance({
      sopInstanceUID: `S1.${i}`,
      seriesInstanceUID: 'S1',
      seriesDescription: 'Sag T2',
      instanceNumber: i + 1,
      imagePositionPatient: [0, 0, i],
      patientAge: '031Y',
      patientSex: 'M',
      bodyPartExamined: i === 0 ? null : 'KNEE',
    }),
  );
  state().completeIntake({ instances, issues: [], ignoredCount: 0, aborted: false });
}

/** Every run of text in an SFDT document, in order. */
function texts(sfdt: string): string[] {
  const found: string[] = [];
  JSON.parse(sfdt, (key, value: unknown) => {
    if (key === 'text' && typeof value === 'string') found.push(value);
    return value;
  });
  return found;
}

describe('report fields', () => {
  const values = () =>
    reportFieldValues({
      study: study(),
      patient: { patientAge: '031Y', patientSex: 'M', patientBirthDate: '19950302', referringPhysicianName: 'Rao^Meera' },
      bodyPart: 'KNEE',
      doctor: 'Dr Ada',
      now: NOW,
    });

  it('reads each field from the study, its patient, the user and the date', () => {
    expect(values()).toEqual({
      PatientName: 'Doe, Jane',
      PatientID: 'PID-1',
      PatientAge: '31 years',
      PatientSex: 'Male',
      PatientAgeSex: '31 years / Male',
      PatientBirthDate: expect.stringContaining('1995'),
      StudyDate: expect.stringMatching(/2026.*10:39/),
      StudyDescription: 'LT KNEE',
      Modality: 'MR',
      BodyPart: 'KNEE',
      AccessionNumber: NOT_RECORDED,
      Series: 'Axial PD FS, Series 8',
      ReportDate: '1 Dec 2026',
      Doctor: 'Dr Ada',
      ReferringDoctor: 'Rao, Meera',
    });
    // Every field the template editor offers has a value.
    expect(Object.keys(values()).sort()).toEqual(REPORT_FIELDS.map((f) => f.key).sort());
  });

  it('shows a dash for what the files do not record', () => {
    const empty = reportFieldValues({
      study: study({ patientName: null, patientID: '  ', studyDate: null, studyTime: null, studyDescription: null }),
      patient: null,
      bodyPart: null,
      doctor: null,
      now: NOW,
    });
    const keys = ['PatientName', 'PatientID', 'PatientAge', 'PatientSex', 'PatientAgeSex', 'StudyDate', 'BodyPart', 'Doctor', 'ReferringDoctor'] as const;
    for (const key of keys) {
      expect(empty[key]).toBe(NOT_RECORDED);
    }
  });

  it('lists series by description, else number, without repeats', () => {
    const repeated = study();
    repeated.series.push({ ...repeated.series[0]!, seriesInstanceUID: 'S3', seriesNumber: 4 });
    expect(seriesNames(repeated)).toEqual(['Axial PD FS', 'Series 8']);
  });

  it('fills placeholders in a document, keeping values as text and unknown placeholders as they are', () => {
    const doc = sfdtDocument([
      paragraph(`Patient: ${fieldToken('PatientName')} (${fieldToken('PatientID')})`),
      paragraph(`{{Unknown}} and ${fieldToken('Doctor')}`),
    ]);
    const filled = fillFields(doc, { ...values(), PatientName: 'O"Brien \\ <b>Pat</b>' } as ReportFieldValues);
    expect(texts(filled)).toEqual(['Patient: O"Brien \\ <b>Pat</b> (PID-1)', '{{Unknown}} and Dr Ada']);
  });

  it('fills single-brace placeholders and the names other reporting systems use, in any case', () => {
    const doc = sfdtDocument([
      paragraph('{PatientName} | {PatientId} | {Age/Sex} | {RefDocName} | {Study} | {ReportDate}'),
      paragraph('{patient_name} {AGE} {Impression} {{Unknown}} {}'),
    ]);
    expect(texts(fillFields(doc, values()))).toEqual([
      'Doe, Jane | PID-1 | 31 years / Male | Rao, Meera | LT KNEE | 1 Dec 2026',
      // Names it does not know stay, for the doctor to fill.
      'Doe, Jane 31 years {Impression} {{Unknown}} {}',
    ]);
    expect(['PatientId', 'Age/Sex', 'RefDocName', 'patient name', 'Impression'].map(resolveField)).toEqual([
      'PatientID',
      'PatientAgeSex',
      'ReferringDoctor',
      'PatientName',
      null,
    ]);
  });

  it('gives the editor every spelling, double braces first so {Key} does not match inside {{Key}}', () => {
    const searches = Object.entries(fieldSearches(values()));
    const at = (token: string) => searches.findIndex(([t]) => t === token);
    expect(searches.find(([t]) => t === '{refdocname}')?.[1]).toBe('Rao, Meera');
    expect(at('{Modality}')).toBeGreaterThan(at('{{Modality}}'));
    expect(at('{{Modality}}')).toBeGreaterThan(-1);
  });
});

describe('report documents', () => {
  it('builds tables across the text width', () => {
    const t = table([[[paragraph('a')], []]], [1, 3]);
    expect(t.grid).toEqual([TEXT_WIDTH / 4, (3 * TEXT_WIDTH) / 4]);
    // Rows carry a format (the editor skips the cells of a row without one); an empty cell still holds a paragraph.
    expect(t.rows[0]!.rowFormat).toEqual({});
    expect(t.rows[0]!.cells[1]!.blocks).toEqual([paragraph('')]);
    expect(texts(sfdtDocument([paragraph([text('Bold', { bold: true })])]))).toEqual(['Bold']);
  });

  it('starts the standard report with the patient and exam fields and the usual sections', () => {
    const runs = texts(standardReport());
    expect(runs[0]).toBe('Radiology report');
    expect(runs).toEqual(expect.arrayContaining(['{{PatientName}}', '{{PatientID}}', '{{PatientAge}} / {{PatientSex}}']));
    for (const section of ['CLINICAL HISTORY', 'TECHNIQUE', 'COMPARISON', 'FINDINGS', 'IMPRESSION']) {
      expect(runs).toContain(section);
    }
    expect(runs.at(-1)).toBe('Reported by {{Doctor}} on {{ReportDate}}');
  });

  it('adds a key image at most 360pt wide, keeping its proportions, with its caption', () => {
    const doc = JSON.parse(keyImageSfdt('data:image/jpeg;base64,AAA', 1024, 512, 'Key image: Sag T2, image 3 of 20'));
    const [image, caption] = doc.sections[0].blocks;
    expect(image.inlines[0]).toMatchObject({ imageString: 'data:image/jpeg;base64,AAA', width: 360, height: 180 });
    expect(caption.inlines[0]).toMatchObject({ text: 'Key image: Sag T2, image 3 of 20', characterFormat: { italic: true } });
    // Small images keep their size.
    const small = JSON.parse(keyImageSfdt('data:,', 200, 100, 'x'));
    expect(small.sections[0].blocks[0].inlines[0]).toMatchObject({ width: 200, height: 100 });
  });

  it('lists measurements, one line each', () => {
    expect(measurementsSfdt([])).toBeNull();
    expect(measurementLine({ label: 'Ellipse ROI', value: 'Area 12 mm²', detail: 'Mean 80 · SD 4', location: null })).toBe(
      'Ellipse ROI: Area 12 mm² (Mean 80 · SD 4)',
    );
    const runs = texts(measurementsSfdt([{ label: 'Length', value: '42.3 mm', detail: null, location: 'Sag T2, image 2' }])!);
    expect(runs).toEqual(['Measurements', '•  Length: 42.3 mm — Sag T2, image 2']);
  });
});

describe('report templates for a study', () => {
  const summary = (id: string, modality: string, bodyPart: string) => ({ id, modality, bodyPart }) as TemplateSummary;

  it('suggests templates for its modality, its body part first, then lists the others', () => {
    const list = [summary('ct', 'CT', 'chest'), summary('mr-brain', 'MR', 'brain'), summary('mr-knee', 'MR', 'Knee')];
    const ranked = rankTemplates(list, ['MR'], 'KNEE');
    expect(ranked.suggested.map((t) => t.id)).toEqual(['mr-knee', 'mr-brain']);
    expect(ranked.others.map((t) => t.id)).toEqual(['ct']);
    expect(rankTemplates(list, ['MR'], null).suggested.map((t) => t.id)).toEqual(['mr-brain', 'mr-knee']);
  });
});

describe('report panel width', () => {
  it('keeps the chosen width between the minimum and what leaves the image room', () => {
    expect(clampReportPanelWidth(100, 1600)).toBe(REPORT_PANEL_MIN_WIDTH);
    expect(clampReportPanelWidth(700.4, 1600)).toBe(700);
    // From lg the series column and the image keep 480px beside the panel.
    expect(clampReportPanelWidth(5000, 1600)).toBe(1600 - REPORT_PANEL_RESERVED_WIDTH);
    // Below lg the panel covers the image, up to the full width.
    expect(maxReportPanelWidth(800)).toBe(800);
    // Never below the minimum, however narrow the window.
    expect(maxReportPanelWidth(300)).toBe(REPORT_PANEL_MIN_WIDTH);
  });

  it('starts at 45% of the window, wide enough for the page, and never past what leaves the image room', () => {
    expect(defaultReportPanelWidth(1600)).toBe(720);
    // At least room for an A4 page at the report's zoom.
    expect(defaultReportPanelWidth(1280)).toBe(680);
    expect(defaultReportPanelWidth(1100)).toBe(1100 - REPORT_PANEL_RESERVED_WIDTH);
    // No window (server rendering): the least default.
    expect(defaultReportPanelWidth(Number.POSITIVE_INFINITY)).toBe(680);
  });

  it('starts at the default without a saved width, and keeps a width the user chose', () => {
    // No window or localStorage in these tests: the default.
    expect(loadReportPanelWidth()).toBe(defaultReportPanelWidth(Number.POSITIVE_INFINITY));
    state().setReportPanelWidth(812.6);
    expect(state().reportPanelWidth).toBe(813);
    state().setReportPanelWidth(10);
    expect(state().reportPanelWidth).toBe(REPORT_PANEL_MIN_WIDTH);
  });
});

describe('report drafts and panel', () => {
  beforeEach(() => {
    state().resetDataset();
    state().setReportPanelOpen(false);
    state().setMetadataPanelOpen(false);
    useAuthStore.getState().setUser({ id: 'u1', name: 'Dr Ada', email: 'ada@example.com' });
  });

  it("fills the fields from the loaded study and the signed-in user, with the study's body part", () => {
    loadStudy();
    expect(reportFieldsForStudy(STUDY, NOW)).toMatchObject({
      PatientAge: '31 years',
      PatientSex: 'Male',
      // The first instance records none; the next one does.
      BodyPart: 'KNEE',
      Doctor: 'Dr Ada',
      ReportDate: '1 Dec 2026',
    });
    expect(reportFieldsForStudy('2.25.999')).toBeNull();
  });

  it('starts the standard report with the fields filled', async () => {
    loadStudy();
    const result = await startReport(STUDY, null);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const runs = texts(result.content);
    expect(runs).toContain('31 years / Male');
    expect(runs.join(' ')).not.toMatch(/\{\{/);
    expect(result.fields.Doctor).toBe('Dr Ada');
    expect(await startReport('2.25.999', null)).toEqual({ ok: false, message: 'Open a study to write its report.' });
  });

  it('keeps no draft for a study that is not loaded, forgets drafts with their study, and discards on request', () => {
    state().saveReport(STUDY, '{"sections":[]}');
    expect(state().reports).toEqual({});

    loadStudy();
    state().saveReport(STUDY, '{"draft":1}');
    state().removeStudy(STUDY);
    expect(state().reports).toEqual({});

    loadStudy();
    state().saveReport(STUDY, '{"draft":2}');
    state().discardReport(STUDY);
    expect(state().reports).toEqual({});
    // Discarding nothing changes nothing.
    const before = state().reports;
    state().discardReport(STUDY);
    expect(state().reports).toBe(before);

    state().saveReport(STUDY, '{"draft":3}');
    state().resetDataset();
    expect(state().reports).toEqual({});
  });

  it('shows one panel on the right at a time: metadata or report', () => {
    state().toggleReportPanel();
    expect(state()).toMatchObject({ isReportPanelOpen: true, isMetadataPanelOpen: false });
    state().toggleMetadataPanel();
    expect(state()).toMatchObject({ isReportPanelOpen: false, isMetadataPanelOpen: true });
    state().setReportPanelOpen(true);
    expect(state()).toMatchObject({ isReportPanelOpen: true, isMetadataPanelOpen: false });
    state().toggleReportPanel();
    expect(state()).toMatchObject({ isReportPanelOpen: false, isMetadataPanelOpen: false });
  });

  it("lists the study's measurements by series and image", () => {
    loadStudy();
    state().setMeasurements([
      { uid: 'b', tool: 'Length', imageId: 'x', value: '10.0 mm', detail: null, selected: false, instanceId: 'S1.2' },
      { uid: 'a', tool: 'Probe', imageId: 'x', value: '120 HU', detail: null, selected: false, instanceId: 'S1.0' },
      { uid: 'c', tool: 'Length', imageId: 'x', value: '5.0 mm', detail: null, selected: false, instanceId: null },
    ]);
    expect(texts(measurementsForReport(STUDY)!)).toEqual([
      'Measurements',
      '•  Pointer HU: 120 HU — Sag T2, image 1',
      '•  Length: 10.0 mm — Sag T2, image 3',
    ]);
  });

  it('says so when the study has no measurements', () => {
    loadStudy();
    expect(measurementsForReport(STUDY)).toBeNull();
    expect(state().toast).toMatch(/^No measurements/);
  });
});
