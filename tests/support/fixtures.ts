import type { ElementSpec } from './dicomWriter.ts';

export const CT_IMAGE_STORAGE = '1.2.840.10008.5.1.4.1.1.2';
export const MR_IMAGE_STORAGE = '1.2.840.10008.5.1.4.1.1.4';

export interface ImageFixture {
  sopClassUID?: string;
  studyUID?: string;
  seriesUID?: string;
  sopUID?: string;
  modality?: string;
  instanceNumber?: number;
  position?: readonly [number, number, number];
  orientation?: readonly number[];
  rows?: number;
  columns?: number;
  bitsAllocated?: number;
  pixelRepresentation?: number;
  /** Pixel data bytes; defaults to zeroed 16-bit samples. Pass null to omit. */
  pixelData?: Uint8Array | null;
  /** Elements that are added, or replace defaults with the same tag. */
  extra?: readonly ElementSpec[];
  /** Tags removed from the defaults. */
  omit?: readonly number[];
}

/** Element list for a plausible single-frame CT slice. */
export function imageElements(f: ImageFixture = {}): ElementSpec[] {
  const rows = f.rows ?? 4;
  const columns = f.columns ?? 4;
  const bitsAllocated = f.bitsAllocated ?? 16;

  const base: ElementSpec[] = [
    { tag: 0x00080008, vr: 'CS', value: ['ORIGINAL', 'PRIMARY', 'AXIAL'] },
    { tag: 0x00080016, vr: 'UI', value: f.sopClassUID ?? CT_IMAGE_STORAGE },
    { tag: 0x00080018, vr: 'UI', value: f.sopUID ?? '2.25.300000000000000000000000000000001' },
    { tag: 0x00080020, vr: 'DA', value: '20240315' },
    { tag: 0x00080030, vr: 'TM', value: '142305.123' },
    { tag: 0x00080050, vr: 'SH', value: 'ACC0001' },
    { tag: 0x00080060, vr: 'CS', value: f.modality ?? 'CT' },
    { tag: 0x00080070, vr: 'LO', value: 'DICOM Desk Phantom Works' },
    { tag: 0x00081030, vr: 'LO', value: 'CT Chest' },
    { tag: 0x0008103e, vr: 'LO', value: 'Axial 1.0mm' },
    { tag: 0x00100010, vr: 'PN', value: 'Doe^Jane^Q' },
    { tag: 0x00100020, vr: 'LO', value: 'PID-0001' },
    { tag: 0x00100030, vr: 'DA', value: '19700101' },
    { tag: 0x00100040, vr: 'CS', value: 'F' },
    { tag: 0x00180015, vr: 'CS', value: 'CHEST' },
    { tag: 0x00180050, vr: 'DS', value: '1.0' },
    { tag: 0x0020000d, vr: 'UI', value: f.studyUID ?? '2.25.100000000000000000000000000000001' },
    { tag: 0x0020000e, vr: 'UI', value: f.seriesUID ?? '2.25.200000000000000000000000000000001' },
    { tag: 0x00200010, vr: 'SH', value: 'S1' },
    { tag: 0x00200011, vr: 'IS', value: '3' },
    { tag: 0x00200012, vr: 'IS', value: '1' },
    { tag: 0x00200013, vr: 'IS', value: String(f.instanceNumber ?? 1) },
    { tag: 0x00200032, vr: 'DS', value: (f.position ?? [-125, -125, 0]).map(String) },
    { tag: 0x00200037, vr: 'DS', value: (f.orientation ?? [1, 0, 0, 0, 1, 0]).map(String) },
    { tag: 0x00200052, vr: 'UI', value: '2.25.400000000000000000000000000000001' },
    { tag: 0x00201041, vr: 'DS', value: String((f.position ?? [0, 0, 0])[2]) },
    { tag: 0x00280002, vr: 'US', value: 1 },
    { tag: 0x00280004, vr: 'CS', value: 'MONOCHROME2' },
    { tag: 0x00280010, vr: 'US', value: rows },
    { tag: 0x00280011, vr: 'US', value: columns },
    { tag: 0x00280030, vr: 'DS', value: ['0.48828125', '0.48828125'] },
    { tag: 0x00280100, vr: 'US', value: bitsAllocated },
    { tag: 0x00280101, vr: 'US', value: bitsAllocated === 16 ? 12 : bitsAllocated },
    { tag: 0x00280102, vr: 'US', value: bitsAllocated === 16 ? 11 : bitsAllocated - 1 },
    { tag: 0x00280103, vr: 'US', value: f.pixelRepresentation ?? 0 },
    { tag: 0x00281050, vr: 'DS', value: ['40', '-600'] },
    { tag: 0x00281051, vr: 'DS', value: ['400', '1500'] },
    { tag: 0x00281052, vr: 'DS', value: '-1024' },
    { tag: 0x00281053, vr: 'DS', value: '1' },
  ];

  if (f.pixelData !== null) {
    const bytes = f.pixelData ?? new Uint8Array(rows * columns * (bitsAllocated / 8));
    base.push({ tag: 0x7fe00010, vr: bitsAllocated > 8 ? 'OW' : 'OB', value: bytes });
  }

  const omit = new Set(f.omit ?? []);
  const overrides = new Map((f.extra ?? []).map((el) => [el.tag, el]));
  const merged = base.filter((el) => !omit.has(el.tag) && !overrides.has(el.tag));
  return [...merged, ...overrides.values()];
}
