/**
 * Generates synthetic DICOM files in ./sample-data for development, demos
 * and browser tests. Everything is computer-generated phantom data; there
 * is no patient information.
 *
 *   npm run samples
 *
 * Output:
 *   sample-data/phantom-ct/   48-slice axial CT phantom and a 1-image scout
 *   sample-data/phantom-mr/   24-slice axial MR head phantom, instance numbers
 *                             run opposite to slice position
 *   sample-data/edge-cases/   files that exercise every intake error path
 *   sample-data/phantom-compressed/
 *                             the MR phantom as JPEG-LS lossless and the CT
 *                             phantom as JPEG 2000 lossless, encoded with the
 *                             same WASM codecs the browser decodes with
 *   public/samples/           the CT phantom again, served by the app itself as
 *                             the built-in sample study, plus manifest.json
 *
 *   node scripts/generate-sample-data.ts --if-missing
 *                             (used by predev/prebuild) does nothing when the
 *                             output already exists
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { TS, writeDicom, type ElementSpec, type WriteOptions } from '../tests/support/dicomWriter.ts';
import { CT_IMAGE_STORAGE, MR_IMAGE_STORAGE, imageElements } from '../tests/support/fixtures.ts';

const OUT = join(import.meta.dirname, '..', 'sample-data');
const PUBLIC_SAMPLES = join(import.meta.dirname, '..', 'public', 'samples');

/** Deterministic UUID-derived UID (PS3.5 B.2): 2.25.<128-bit integer>. */
function uid(label: string): string {
  const hex = createHash('sha256').update(`dicom-desk:${label}`).digest('hex').slice(0, 32);
  return `2.25.${BigInt(`0x${hex}`).toString()}`;
}

/** Small deterministic PRNG so every run produces identical files. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

const inEllipse = (x: number, y: number, cx: number, cy: number, a: number, b: number) =>
  ((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 <= 1;

function write(path: string, bytes: Uint8Array): void {
  writeFileSync(path, bytes);
}

function studyElements(prefix: string, patient: string, patientId: string, description: string, date: string): ElementSpec[] {
  return [
    { tag: 0x00100010, vr: 'PN', value: patient },
    { tag: 0x00100020, vr: 'LO', value: patientId },
    { tag: 0x00100030, vr: 'DA', value: '19800101' },
    { tag: 0x00100040, vr: 'CS', value: 'O' },
    { tag: 0x00081030, vr: 'LO', value: description },
    { tag: 0x00080020, vr: 'DA', value: date },
    { tag: 0x00080030, vr: 'TM', value: '093000' },
    { tag: 0x00080050, vr: 'SH', value: `${prefix}-ACC` },
    { tag: 0x00200010, vr: 'SH', value: prefix },
    { tag: 0x00080070, vr: 'LO', value: 'DICOM Desk synthetic phantom' },
  ];
}

// ---------------------------------------------------------------- CT phantom

function ctSlice(size: number, spacing: number, zMm: number, random: () => number): Uint8Array {
  const pixels = new Uint16Array(size * size);
  const half = (size * spacing) / 2;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      // Patient coordinates in mm, origin at the image centre.
      const x = col * spacing - half + spacing / 2;
      const y = row * spacing - half + spacing / 2;
      let hu = -1000;
      if (inEllipse(x, y, 0, 0, 115, 88)) hu = 30;
      if (inEllipse(x, y, 0, 0, 110, 83) && !inEllipse(x, y, 0, 0, 100, 74)) hu = -90; // subcutaneous fat
      if (zMm > 15 && zMm < 105) {
        if (inEllipse(x, y, -46, -6, 36, 52) || inEllipse(x, y, 46, -6, 36, 52)) hu = -840; // lungs
        if (inEllipse(x, y, 14, 12, 26, 22) && zMm > 35 && zMm < 85) hu = 45; // heart
      }
      if (inEllipse(x, y, 0, 58, 13, 13)) hu = 650; // vertebral body
      if (inEllipse(x, y, 0, 58, 6, 6)) hu = 250;
      if (inEllipse(x, y, 92, 0, 5, 5)) hu = 1000; // calibration rods
      if (inEllipse(x, y, -92, 0, 5, 5)) hu = -100;
      // Spherical nodule in the left lung, r = 9 mm around z = 60 mm.
      const dz = zMm - 60;
      if (Math.abs(dz) < 9 && inEllipse(x, y, 48, -14, Math.sqrt(81 - dz * dz), Math.sqrt(81 - dz * dz))) hu = 55;
      const noise = hu > -950 ? (random() - 0.5) * 24 : (random() - 0.5) * 6;
      pixels[row * size + col] = Math.max(0, Math.min(4095, Math.round(hu + noise + 1024)));
    }
  }
  return new Uint8Array(pixels.buffer);
}

function generateCt(): ElementSpec[] {
  const dir = join(OUT, 'phantom-ct');
  mkdirSync(dir, { recursive: true });
  const random = mulberry32(42);
  const size = 256;
  const spacing = 1.0;
  const slices = 48;
  const thickness = 2.5;
  const study = studyElements('CT', 'PHANTOM^ALPHA', 'DD-0001', 'Synthetic chest phantom', '20240315');
  const studyUID = uid('ct-study');
  const axialUID = uid('ct-axial');

  // File names deliberately do not follow slice order.
  const names = shuffled(
    Array.from({ length: slices }, (_, i) => `IM${String(1000 + i * 7).padStart(6, '0')}`),
    random,
  );

  let first: ElementSpec[] = [];
  for (let i = 0; i < slices; i++) {
    const z = i * thickness;
    const elements = imageElements({
      sopClassUID: CT_IMAGE_STORAGE,
      studyUID,
      seriesUID: axialUID,
      sopUID: uid(`ct-axial-${i}`),
      modality: 'CT',
      instanceNumber: i + 1,
      position: [-(size * spacing) / 2, -(size * spacing) / 2, z],
      rows: size,
      columns: size,
      pixelData: ctSlice(size, spacing, z, random),
      extra: [
        ...study,
        { tag: 0x0008103e, vr: 'LO', value: 'Axial 2.5 mm' },
        { tag: 0x00200011, vr: 'IS', value: '2' },
        { tag: 0x00180050, vr: 'DS', value: String(thickness) },
        { tag: 0x00180015, vr: 'CS', value: 'CHEST' },
        { tag: 0x00280030, vr: 'DS', value: [String(spacing), String(spacing)] },
        { tag: 0x00280101, vr: 'US', value: 12 },
        { tag: 0x00281050, vr: 'DS', value: ['-600', '40'] },
        { tag: 0x00281051, vr: 'DS', value: ['1500', '400'] },
        { tag: 0x00200052, vr: 'UI', value: uid('ct-frame-of-reference') },
      ],
    });
    if (i === 20) first = elements;
    write(join(dir, names[i] as string), writeDicom(elements));
  }

  // A single coronal scout image in its own series.
  const scout = imageElements({
    sopClassUID: CT_IMAGE_STORAGE,
    studyUID,
    seriesUID: uid('ct-scout'),
    sopUID: uid('ct-scout-1'),
    modality: 'CT',
    instanceNumber: 1,
    position: [-128, 0, 128],
    orientation: [1, 0, 0, 0, 0, -1],
    rows: size,
    columns: size,
    pixelData: ctSlice(size, spacing, 60, random),
    extra: [
      ...study,
      { tag: 0x0008103e, vr: 'LO', value: 'Scout' },
      { tag: 0x00200011, vr: 'IS', value: '1' },
      { tag: 0x00080008, vr: 'CS', value: ['ORIGINAL', 'PRIMARY', 'LOCALIZER'] },
      { tag: 0x00280030, vr: 'DS', value: ['1', '1'] },
    ],
  });
  write(join(dir, 'SCOUT0001.dcm'), writeDicom(scout));
  return first;
}

// ---------------------------------------------------------------- MR phantom

function mrSlice(size: number, spacing: number, zMm: number, random: () => number): Uint8Array {
  const pixels = new Uint16Array(size * size);
  const half = (size * spacing) / 2;
  const scale = Math.sqrt(Math.max(0, 1 - ((zMm - 60) / 75) ** 2)); // head narrows towards the vertex
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = col * spacing - half;
      const y = row * spacing - half;
      let s = 0;
      if (inEllipse(x, y, 0, 0, 78 * scale, 95 * scale)) s = 950; // scalp fat
      if (inEllipse(x, y, 0, 0, 72 * scale, 89 * scale)) s = 120; // skull
      if (inEllipse(x, y, 0, 0, 67 * scale, 84 * scale)) s = 520; // grey matter
      if (inEllipse(x, y, 0, 0, 55 * scale, 70 * scale)) s = 760; // white matter
      if (zMm > 40 && zMm < 85) {
        if (inEllipse(x, y, -10, -5, 6, 22 * scale) || inEllipse(x, y, 10, -5, 6, 22 * scale)) s = 180; // ventricles
      }
      const noise = s > 0 ? (random() - 0.5) * 40 : random() * 12;
      pixels[row * size + col] = Math.max(0, Math.min(4095, Math.round(s + noise)));
    }
  }
  return new Uint8Array(pixels.buffer);
}

function generateMr(): void {
  const dir = join(OUT, 'phantom-mr');
  mkdirSync(dir, { recursive: true });
  const random = mulberry32(7);
  const size = 256;
  const spacing = 0.9375;
  const slices = 24;
  const study = studyElements('MR', 'PHANTOM^BETA', 'DD-0002', 'Synthetic head phantom', '20240402');
  const studyUID = uid('mr-study');
  const seriesUID = uid('mr-t1');

  for (let i = 0; i < slices; i++) {
    // Instance 1 is the most superior slice: numbering runs against position.
    const z = (slices - 1 - i) * 5;
    const elements = imageElements({
      sopClassUID: MR_IMAGE_STORAGE,
      studyUID,
      seriesUID,
      sopUID: uid(`mr-t1-${i}`),
      modality: 'MR',
      instanceNumber: i + 1,
      position: [-(size * spacing) / 2, -(size * spacing) / 2, z],
      rows: size,
      columns: size,
      pixelData: mrSlice(size, spacing, z, random),
      omit: [0x00281052, 0x00281053],
      extra: [
        ...study,
        { tag: 0x0008103e, vr: 'LO', value: 'T1 axial' },
        { tag: 0x00200011, vr: 'IS', value: '5' },
        { tag: 0x00180050, vr: 'DS', value: '5' },
        { tag: 0x00180015, vr: 'CS', value: 'HEAD' },
        { tag: 0x00280030, vr: 'DS', value: [String(spacing), String(spacing)] },
        { tag: 0x00281050, vr: 'DS', value: '600' },
        { tag: 0x00281051, vr: 'DS', value: '1200' },
        { tag: 0x00200052, vr: 'UI', value: uid('mr-frame-of-reference') },
      ],
    });
    write(join(dir, `MR.${String(i + 1).padStart(3, '0')}.dcm`), writeDicom(elements, { transferSyntaxUID: TS.ImplicitLittle }));
  }
}

// ---------------------------------------------------------------- edge cases

function generateEdgeCases(ctReference: ElementSpec[]): void {
  const dir = join(OUT, 'edge-cases');
  mkdirSync(dir, { recursive: true });
  const base = { studyUID: uid('edge-study'), seriesUID: uid('edge-series'), rows: 16, columns: 16 };
  const study = studyElements('EDGE', 'PHANTOM^EDGE', 'DD-0003', 'Edge cases', '20240501');
  const dicom = (name: string, sop: string, extraOptions: WriteOptions = {}, fixture = {}) =>
    write(join(dir, name), writeDicom(imageElements({ ...base, sopUID: uid(sop), extra: study, ...fixture }), extraOptions));

  writeFileSync(join(dir, 'notes.txt'), 'This is a text file, not DICOM.\n');
  writeFileSync(join(dir, '.DS_Store'), new Uint8Array(64));

  const full = writeDicom(imageElements({ ...base, sopUID: uid('truncated'), rows: 64, columns: 64, extra: study }));
  write(join(dir, 'truncated.dcm'), full.slice(0, full.length - 2000));

  dicom('multiframe.dcm', 'multiframe', {}, {
    pixelData: new Uint8Array(16 * 16 * 2 * 4),
    extra: [...study, { tag: 0x00280008, vr: 'IS', value: '4' }],
  });
  dicom('report.dcm', 'report', {}, {
    pixelData: null,
    modality: 'SR',
    sopClassUID: '1.2.840.10008.5.1.4.1.1.88.22',
  });
  dicom('video.dcm', 'video', { transferSyntaxUID: TS.Mpeg2, encapsulatedFrames: [new Uint8Array(64)] }, { pixelData: null });
  dicom('missing-uids.dcm', 'missing-uids', {}, { omit: [0x0020000d, 0x0020000e] });
  dicom('DICOMDIR', 'dicomdir', { mediaStorageSOPClassUID: '1.2.840.10008.1.3.10' }, { pixelData: null });
  dicom('deflated.dcm', 'deflated', { transferSyntaxUID: TS.Deflated, deflate: (b) => new Uint8Array(deflateRawSync(b)) });

  // An exact copy of a CT slice: a duplicate when loaded together with phantom-ct.
  write(join(dir, 'ct-duplicate.dcm'), writeDicom(ctReference));

  // A series whose first image passes intake (headers are fine) but cannot be
  // decoded: its "JPEG" data is garbage. The viewer must skip to image 2.
  const decodeSeries = { studyUID: base.studyUID, seriesUID: uid('decode-series'), rows: 64, columns: 64 };
  const gradient = (shift: number) => {
    const pixels = new Uint16Array(64 * 64);
    for (let i = 0; i < pixels.length; i++) pixels[i] = ((i % 64) * 32 + (Math.floor(i / 64) + shift) * 8) % 2048;
    return new Uint8Array(pixels.buffer);
  };
  const decodeExtra = (n: number): ElementSpec[] => [
    ...study,
    { tag: 0x0008103e, vr: 'LO', value: 'Decode fallback' },
    { tag: 0x00200011, vr: 'IS', value: '7' },
    { tag: 0x00281050, vr: 'DS', value: '1024' },
    { tag: 0x00281051, vr: 'DS', value: '2048' },
    { tag: 0x00200013, vr: 'IS', value: String(n) },
  ];
  write(
    join(dir, 'decode-1-broken-jpeg.dcm'),
    writeDicom(
      imageElements({ ...decodeSeries, sopUID: uid('decode-1'), position: [0, 0, 0], pixelData: null, extra: decodeExtra(1) }),
      { transferSyntaxUID: TS.JpegBaseline, encapsulatedFrames: [new Uint8Array(256).fill(0x5a)] },
    ),
  );
  for (const n of [2, 3]) {
    write(
      join(dir, `decode-${n}.dcm`),
      writeDicom(
        imageElements({
          ...decodeSeries,
          sopUID: uid(`decode-${n}`),
          position: [0, 0, n - 1],
          pixelData: gradient(n * 8),
          extra: decodeExtra(n),
        }),
      ),
    );
  }
}

// ---------------------------------------------------------- compressed copies

interface FrameInfo {
  width: number;
  height: number;
  bitsPerSample: number;
  componentCount: number;
  isSigned: boolean;
}

interface WasmCodec {
  getDecodedBuffer(frame?: FrameInfo): Uint8Array;
  getEncodedBuffer(length?: number): Uint8Array;
  encode(): void;
  decode(): void;
}

type CodecModule = Record<string, new () => WasmCodec>;

/**
 * Encodes with a Cornerstone codec package (the same WASM the browser uses to
 * decode) and decodes the result again, so a lossy or broken encode fails here.
 */
function makeLosslessEncoder(module: CodecModule, encoderName: string, decoderName: string) {
  return (pixels: Uint8Array, frame: FrameInfo): Uint8Array => {
    const encoder = new module[encoderName]!();
    encoder.getDecodedBuffer(frame).set(pixels);
    encoder.encode();
    const encoded = encoder.getEncodedBuffer().slice();

    const decoder = new module[decoderName]!();
    decoder.getEncodedBuffer(encoded.length).set(encoded);
    decoder.decode();
    const decoded = decoder.getDecodedBuffer();
    if (decoded.length !== pixels.length || decoded.some((byte, i) => byte !== pixels[i])) {
      throw new Error(`${encoderName}: round trip is not lossless`);
    }
    return encoded;
  };
}

async function generateCompressed(): Promise<void> {
  const dir = join(OUT, 'phantom-compressed');
  mkdirSync(dir, { recursive: true });
  const require = createRequire(import.meta.url);
  const loadCodec = (specifier: string) => (require(specifier) as () => Promise<CodecModule>)();
  const jpegLS = makeLosslessEncoder(await loadCodec('@cornerstonejs/codec-charls/wasmjs'), 'JpegLSEncoder', 'JpegLSDecoder');
  const jpeg2000 = makeLosslessEncoder(await loadCodec('@cornerstonejs/codec-openjpeg/wasmjs'), 'J2KEncoder', 'J2KDecoder');
  const frame: FrameInfo = { width: 256, height: 256, bitsPerSample: 16, componentCount: 1, isSigned: false };

  // MR head phantom, JPEG-LS lossless, as a second series of the MR study.
  const mrRandom = mulberry32(11);
  const mrStudy = studyElements('MR', 'PHANTOM^BETA', 'DD-0002', 'Synthetic head phantom', '20240402');
  for (let i = 0; i < 24; i++) {
    const z = (23 - i) * 5;
    const elements = imageElements({
      sopClassUID: MR_IMAGE_STORAGE,
      studyUID: uid('mr-study'),
      seriesUID: uid('mr-t1-jpegls'),
      sopUID: uid(`mr-t1-jpegls-${i}`),
      modality: 'MR',
      instanceNumber: i + 1,
      position: [-120, -120, z],
      rows: 256,
      columns: 256,
      pixelData: null,
      omit: [0x00281052, 0x00281053],
      extra: [
        ...mrStudy,
        { tag: 0x0008103e, vr: 'LO', value: 'T1 axial (JPEG-LS)' },
        { tag: 0x00200011, vr: 'IS', value: '6' },
        { tag: 0x00180050, vr: 'DS', value: '5' },
        { tag: 0x00280030, vr: 'DS', value: ['0.9375', '0.9375'] },
        { tag: 0x00281050, vr: 'DS', value: '600' },
        { tag: 0x00281051, vr: 'DS', value: '1200' },
        { tag: 0x00200052, vr: 'UI', value: uid('mr-frame-of-reference') },
      ],
    });
    const encoded = jpegLS(mrSlice(256, 0.9375, z, mrRandom), frame);
    write(
      join(dir, `MR-JLS.${String(i + 1).padStart(3, '0')}.dcm`),
      writeDicom(elements, { transferSyntaxUID: '1.2.840.10008.1.2.4.80', encapsulatedFrames: [encoded] }),
    );
  }

  // CT chest phantom, JPEG 2000 lossless, as a second series of the CT study.
  const ctRandom = mulberry32(23);
  const ctStudy = studyElements('CT', 'PHANTOM^ALPHA', 'DD-0001', 'Synthetic chest phantom', '20240315');
  for (let i = 0; i < 48; i++) {
    const z = i * 2.5;
    const elements = imageElements({
      sopClassUID: CT_IMAGE_STORAGE,
      studyUID: uid('ct-study'),
      seriesUID: uid('ct-axial-j2k'),
      sopUID: uid(`ct-axial-j2k-${i}`),
      modality: 'CT',
      instanceNumber: i + 1,
      position: [-128, -128, z],
      rows: 256,
      columns: 256,
      pixelData: null,
      extra: [
        ...ctStudy,
        { tag: 0x0008103e, vr: 'LO', value: 'Axial 2.5 mm (JPEG 2000)' },
        { tag: 0x00200011, vr: 'IS', value: '3' },
        { tag: 0x00180050, vr: 'DS', value: '2.5' },
        { tag: 0x00280030, vr: 'DS', value: ['1', '1'] },
        { tag: 0x00281050, vr: 'DS', value: ['40', '-600'] },
        { tag: 0x00281051, vr: 'DS', value: ['400', '1500'] },
        { tag: 0x00200052, vr: 'UI', value: uid('ct-frame-of-reference') },
      ],
    });
    const encoded = jpeg2000(ctSlice(256, 1, z, ctRandom), frame);
    write(
      join(dir, `CT-J2K.${String(i + 1).padStart(3, '0')}.dcm`),
      writeDicom(elements, { transferSyntaxUID: '1.2.840.10008.1.2.4.90', encapsulatedFrames: [encoded] }),
    );
  }
}

// ------------------------------------------------------ built-in app sample

/**
 * Copies the CT phantom to public/samples so the app can offer it as a
 * sample study (fetched from the app's own origin, nothing leaves the
 * browser), with a manifest describing it for the study list.
 */
function publishAppSample(): void {
  const id = 'chest-ct';
  const target = join(PUBLIC_SAMPLES, id);
  rmSync(PUBLIC_SAMPLES, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  cpSync(join(OUT, 'phantom-ct'), target, { recursive: true });
  const files = readdirSync(target).sort();
  const manifest = {
    samples: [
      {
        id,
        studyInstanceUID: uid('ct-study'),
        patientName: 'PHANTOM^ALPHA',
        patientID: 'DD-0001',
        studyDate: '20240315',
        studyTime: '093000',
        studyDescription: 'Synthetic chest phantom',
        accessionNumber: 'CT-ACC',
        modalities: ['CT'],
        seriesCount: 2,
        imageCount: files.length,
        files: files.map((name) => `${id}/${name}`),
      },
    ],
  };
  writeFileSync(join(PUBLIC_SAMPLES, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
}

if (process.argv.includes('--if-missing') && existsSync(OUT) && existsSync(join(PUBLIC_SAMPLES, 'manifest.json'))) {
  process.exit(0);
}

rmSync(OUT, { recursive: true, force: true });
const reference = generateCt();
generateMr();
generateEdgeCases(reference);
await generateCompressed();
publishAppSample();
console.log(`Synthetic DICOM samples written to ${OUT} and ${PUBLIC_SAMPLES}`);
