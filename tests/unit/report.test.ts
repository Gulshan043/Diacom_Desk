import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  REPORT_PANEL_DEFAULT_WIDTH,
  REPORT_PANEL_MIN_WIDTH,
  REPORT_PANEL_RESERVED_WIDTH,
  clampReportPanelWidth,
  loadReportPanelWidth,
  maxReportPanelWidth,
} from '@/lib/report/panelWidth';
import { escapeHtml, keyImageHtml, measurementsHtml, reportTemplate, seriesNames } from '@/lib/report/reportTemplate';
import { useViewerStore } from '@/store/viewerStore';
import type { DicomStudy } from '@/types/dicom';
import { makeInstance } from '../support/instances';

// The capture needs Cornerstone and a canvas; these tests only cover what the service reads from the store.
vi.mock('@/services/viewerService', () => ({ capturePaneImage: () => null }));
const { measurementsForReport, reportForStudy } = await import('@/services/reportService');

const STUDY = '2.25.100';
const state = () => useViewerStore.getState();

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
    }),
  );
  state().completeIntake({ instances, issues: [], ignoredCount: 0, aborted: false });
}

describe('report template', () => {
  it('starts with the patient and exam, then empty sections', () => {
    const html = reportTemplate(study(), { patientAge: '031Y', patientSex: 'M' });
    expect(html).toContain('<td>Doe, Jane</td>');
    expect(html).toContain('<td>PID-1</td>');
    expect(html).toContain('<td>31 years / Male</td>');
    expect(html).toContain('<td>23-Aug-2026 10:39</td>');
    expect(html).toContain('<td>MR · LT KNEE</td>');
    // Missing attributes read as a dash, not as blank cells.
    expect(html).toContain('<strong>Accession</strong></td><td>—</td>');
    expect(html).toContain('MR examination. Series: Axial PD FS, Series 8.');
    for (const section of ['Clinical history', 'Technique', 'Comparison', 'Findings', 'Impression']) {
      expect(html).toContain(`<h3>${section}</h3>`);
    }
  });

  it('escapes header values, which come from untrusted files', () => {
    const html = reportTemplate(
      study({ patientName: '<b>Doe</b>', patientID: '<img src=x onerror=alert(1)>', studyDescription: 'A & "B"' }),
      null,
    );
    expect(html).not.toContain('<b>');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).toContain('A &amp; &quot;B&quot;');
    expect(escapeHtml(`'`)).toBe('&#39;');
  });

  it('lists each series name once', () => {
    const s = study();
    s.series.push({ ...s.series[0]!, seriesInstanceUID: 'S3' });
    expect(seriesNames(s)).toEqual(['Axial PD FS', 'Series 8']);
  });

  it('builds key images and measurement lists', () => {
    expect(keyImageHtml('data:image/jpeg;base64,AAA', 'Key image: <T2>')).toBe(
      '<p><img class="e-rte-image e-imginline" src="data:image/jpeg;base64,AAA" alt="Key image: &lt;T2&gt;" style="width: 100%; max-width: 32rem;"></p>' +
        '<p><em>Key image: &lt;T2&gt;</em></p>',
    );
    expect(measurementsHtml([])).toBe('');
    expect(
      measurementsHtml([
        { label: 'Length', value: '42.3 mm', detail: null, location: 'Sag T2, image 2' },
        { label: 'Ellipse ROI', value: 'Area 12 mm²', detail: 'Mean 80 · SD 4', location: null },
      ]),
    ).toBe(
      '<p><strong>Measurements</strong></p><ul><li>Length: 42.3 mm — Sag T2, image 2</li>' +
        '<li>Ellipse ROI: Area 12 mm² (Mean 80 · SD 4)</li></ul>',
    );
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

  it('starts at the default without a saved width, and keeps a width the user chose', () => {
    // No localStorage in these tests: the default.
    expect(loadReportPanelWidth()).toBe(REPORT_PANEL_DEFAULT_WIDTH);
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
  });

  it('opens a new study with the template, then with its draft', () => {
    loadStudy();
    expect(reportForStudy(STUDY)).toContain('<td>31 years / Male</td>');
    state().saveReport(STUDY, '<p>Normal knee.</p>');
    expect(reportForStudy(STUDY)).toBe('<p>Normal knee.</p>');
  });

  it('keeps no draft for a study that is not loaded, and forgets drafts with their study', () => {
    state().saveReport(STUDY, '<p>Too late</p>');
    expect(state().reports).toEqual({});

    loadStudy();
    state().saveReport(STUDY, '<p>Draft</p>');
    state().removeStudy(STUDY);
    expect(state().reports).toEqual({});

    loadStudy();
    state().saveReport(STUDY, '<p>Draft</p>');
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
    expect(measurementsForReport(STUDY)).toBe(
      '<p><strong>Measurements</strong></p><ul><li>Pointer HU: 120 HU — Sag T2, image 1</li>' +
        '<li>Length: 10.0 mm — Sag T2, image 3</li></ul>',
    );
  });

  it('says so when the study has no measurements', () => {
    loadStudy();
    expect(measurementsForReport(STUDY)).toBeNull();
    expect(state().toast).toMatch(/^No measurements/);
  });
});
