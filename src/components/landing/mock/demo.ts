/** The made-up study every picture on the page shows. Its name says what it is. */
export const DEMO = {
  patient: 'DEMO, SYNTHETIC',
  patientId: 'DEMO-0001',
  ageSex: '— / Other',
  date: '10-Dec-2026',
  exam: 'CT · Synthetic chest',
  accession: 'DEMO-CT',
  series: 'Axial 2.5 mm',
} as const;

/** Orange, as the viewer draws measurements (lib/cornerstone/measurementStyle.ts). */
export const MEASUREMENT_COLOR = 'rgb(255, 165, 0)';

/** The demo study's measurements, worded as the report lists them (measurementLine, lib/report/reportTemplate.ts). */
export const DEMO_MEASUREMENTS = [
  'Length: 35.4 mm — Axial 2.5 mm, image 25',
  'Ellipse ROI: Mean 142.0 HU (SD 11.8 · Area 903 mm²) — Axial 2.5 mm, image 25',
] as const;
