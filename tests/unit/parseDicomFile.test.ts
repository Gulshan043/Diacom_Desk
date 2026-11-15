import { deflateRawSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import { HEADER_PROBE_BYTES, parseDicomFile } from '@/lib/dicom/parseDicomFile';
import type { Assessment } from '@/lib/dicom/assessInstance';
import { TS, toFile, writeDicom, type ElementSpec, type WriteOptions } from '../support/dicomWriter';
import { imageElements, type ImageFixture } from '../support/fixtures';

const deflate = (bytes: Uint8Array) => new Uint8Array(deflateRawSync(bytes));

function dicomFile(fixture: ImageFixture = {}, options: WriteOptions = {}, name = 'image.dcm'): File {
  return toFile(writeDicom(imageElements(fixture), options), name);
}

function expectOk(result: Assessment) {
  if (!result.ok) throw new Error(`Expected success, got ${result.code}: ${result.message}`);
  return result.metadata;
}

function expectFailure(result: Assessment, code: string) {
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.code).toBe(code);
}

describe('parseDicomFile: valid files', () => {
  it('extracts metadata from an explicit VR little endian CT slice', async () => {
    const m = expectOk(await parseDicomFile(dicomFile({ instanceNumber: 7, position: [-125, -125, 42.5] })));

    expect(m).toMatchObject({
      sopClassUID: '1.2.840.10008.5.1.4.1.1.2',
      sopInstanceUID: '2.25.300000000000000000000000000000001',
      studyInstanceUID: '2.25.100000000000000000000000000000001',
      seriesInstanceUID: '2.25.200000000000000000000000000000001',
      transferSyntaxUID: TS.ExplicitLittle,
      patientName: 'Doe^Jane^Q',
      patientID: 'PID-0001',
      patientSex: 'F',
      studyDate: '20240315',
      studyTime: '142305.123',
      studyDescription: 'CT Chest',
      accessionNumber: 'ACC0001',
      modality: 'CT',
      seriesDescription: 'Axial 1.0mm',
      seriesNumber: 3,
      bodyPartExamined: 'CHEST',
      instanceNumber: 7,
      rows: 4,
      columns: 4,
      numberOfFrames: 1,
      samplesPerPixel: 1,
      photometricInterpretation: 'MONOCHROME2',
      bitsAllocated: 16,
      bitsStored: 12,
      pixelRepresentation: 0,
      pixelSpacing: [0.48828125, 0.48828125],
      sliceThickness: 1,
      sliceLocation: 42.5,
      imagePositionPatient: [-125, -125, 42.5],
      imageOrientationPatient: [1, 0, 0, 0, 1, 0],
      windowCenter: [40, -600],
      windowWidth: [400, 1500],
      rescaleIntercept: -1024,
      rescaleSlope: 1,
    });
    expect(m.imageType).toEqual(['ORIGINAL', 'PRIMARY', 'AXIAL']);
  });

  it('reads implicit VR little endian files', async () => {
    const m = expectOk(await parseDicomFile(dicomFile({ rows: 8, columns: 6 }, { transferSyntaxUID: TS.ImplicitLittle })));
    expect(m.transferSyntaxUID).toBe(TS.ImplicitLittle);
    expect([m.rows, m.columns]).toEqual([8, 6]);
    expect(m.patientName).toBe('Doe^Jane^Q');
  });

  it('reads explicit VR big endian binary values correctly', async () => {
    const m = expectOk(await parseDicomFile(dicomFile({ rows: 300, columns: 2 }, { transferSyntaxUID: TS.ExplicitBig })));
    expect([m.rows, m.columns, m.bitsAllocated]).toEqual([300, 2, 16]);
  });

  it('inflates deflated data sets, then reports them as not displayable', async () => {
    // Cornerstone 5's loader cannot display deflated files (see transferSyntax.ts).
    // A failed inflate would surface as "corrupted"; reaching the transfer
    // syntax check proves the header was inflated and parsed.
    const file = dicomFile({ instanceNumber: 12 }, { transferSyntaxUID: TS.Deflated, deflate });
    const result = await parseDicomFile(file);
    expectFailure(result, 'unsupported-transfer-syntax');
    if (!result.ok) expect(result.message).toMatch(/Deflated Explicit VR Little Endian/);
  });

  it('accepts compressed images without decoding them', async () => {
    const file = dicomFile(
      { pixelData: null },
      { transferSyntaxUID: TS.JpegBaseline, encapsulatedFrames: [new Uint8Array([0xff, 0xd8, 0xff, 0xd9])] },
    );
    expect(expectOk(await parseDicomFile(file)).transferSyntaxUID).toBe(TS.JpegBaseline);
  });

  it('reads only the header of a large file', async () => {
    const file = dicomFile({ rows: 512, columns: 512 }); // 512 KiB of pixel data
    expect(file.size).toBeGreaterThan(HEADER_PROBE_BYTES * 2);
    const fullRead = vi.spyOn(file, 'arrayBuffer');
    const slice = vi.spyOn(file, 'slice');

    expectOk(await parseDicomFile(file));
    expect(slice).toHaveBeenCalledWith(0, HEADER_PROBE_BYTES);
    expect(fullRead).not.toHaveBeenCalled();
  });

  it('falls back to a full read when the header is larger than the probe', async () => {
    const largePrivate: ElementSpec = { tag: 0x00291010, vr: 'OB', value: new Uint8Array(HEADER_PROBE_BYTES + 1000) };
    const file = dicomFile({ rows: 512, columns: 512, extra: [largePrivate] });
    const fullRead = vi.spyOn(file, 'arrayBuffer');

    const m = expectOk(await parseDicomFile(file));
    expect(fullRead).toHaveBeenCalled();
    expect([m.rows, m.columns]).toEqual([512, 512]);
  });
});

describe('parseDicomFile: missing metadata', () => {
  it('reports optional attributes as null or empty instead of failing', async () => {
    const file = dicomFile({
      omit: [
        0x00100010, 0x00100020, 0x00080020, 0x00081030, 0x0008103e, 0x00200011, 0x00200013, 0x00200032,
        0x00200037, 0x00280030, 0x00281050, 0x00281051, 0x00281052, 0x00281053, 0x00080060, 0x00080008,
      ],
    });
    const m = expectOk(await parseDicomFile(file));
    expect(m).toMatchObject({
      patientName: null,
      patientID: null,
      studyDate: null,
      studyDescription: null,
      seriesDescription: null,
      seriesNumber: null,
      instanceNumber: null,
      modality: null,
      imagePositionPatient: null,
      imageOrientationPatient: null,
      pixelSpacing: null,
      rescaleIntercept: null,
      rescaleSlope: null,
    });
    expect(m.windowCenter).toEqual([]);
    expect(m.windowWidth).toEqual([]);
    expect(m.imageType).toEqual([]);
  });

  it('reads age, protocol and kVp when present', async () => {
    const file = dicomFile({
      extra: [
        { tag: 0x00101010, vr: 'AS', value: '045Y' },
        { tag: 0x00180060, vr: 'DS', value: '120' },
        { tag: 0x00181030, vr: 'LO', value: 'Chest routine' },
      ],
    });
    expect(expectOk(await parseDicomFile(file))).toMatchObject({ patientAge: '045Y', kvp: 120, protocolName: 'Chest routine' });
    expect(expectOk(await parseDicomFile(dicomFile()))).toMatchObject({ patientAge: null, kvp: null, protocolName: null });
  });

  it('ignores malformed numeric and vector values', async () => {
    const file = dicomFile({
      extra: [
        { tag: 0x00200013, vr: 'IS', value: 'abc' },
        { tag: 0x00200032, vr: 'DS', value: ['1', '2'] },
        { tag: 0x00280030, vr: 'DS', value: ['0', '0.5'] },
      ],
    });
    const m = expectOk(await parseDicomFile(file));
    expect(m.instanceNumber).toBeNull();
    expect(m.imagePositionPatient).toBeNull();
    expect(m.pixelSpacing).toBeNull();
  });

  it('falls back to the file meta SOP Instance UID', async () => {
    const m = expectOk(await parseDicomFile(dicomFile({ omit: [0x00080018] })));
    expect(m.sopInstanceUID).toBe('1.2.3.4');
  });

  it('rejects files without study or series identifiers', async () => {
    const result = await parseDicomFile(dicomFile({ omit: [0x0020000d, 0x0020000e] }));
    expectFailure(result, 'missing-identifiers');
    if (!result.ok) expect(result.detail).toBe('Missing: Study Instance UID, Series Instance UID');
  });

  it('rejects images without rows and columns', async () => {
    expectFailure(await parseDicomFile(dicomFile({ omit: [0x00280010] })), 'invalid-image');
  });
});

describe('parseDicomFile: invalid and unsupported files', () => {
  it('rejects empty files', async () => {
    expectFailure(await parseDicomFile(new File([], 'empty.dcm')), 'empty-file');
  });

  it('rejects files that are not DICOM', async () => {
    expectFailure(await parseDicomFile(new File(['hello world'], 'notes.txt')), 'not-dicom');
    const jpegLike = new Uint8Array(400).fill(0xff);
    expectFailure(await parseDicomFile(toFile(jpegLike, 'photo.jpg')), 'not-dicom');
  });

  it('rejects DICOM data without the P10 preamble', async () => {
    expectFailure(await parseDicomFile(dicomFile({}, { omitPreamble: true })), 'not-dicom');
  });

  it('rejects files truncated inside the header', async () => {
    const bytes = writeDicom(imageElements());
    const cut = toFile(bytes.slice(0, 400), 'cut.dcm');
    expectFailure(await parseDicomFile(cut), 'corrupted');
  });

  it('rejects files with truncated pixel data', async () => {
    const bytes = writeDicom(imageElements({ rows: 64, columns: 64 }));
    const cut = toFile(bytes.slice(0, bytes.length - 100), 'cut.dcm');
    const result = await parseDicomFile(cut);
    expectFailure(result, 'corrupted');
    if (!result.ok) expect(result.message).toMatch(/truncated/);
  });

  it('rejects pixel data smaller than the image dimensions', async () => {
    const file = dicomFile({ rows: 16, columns: 16, pixelData: new Uint8Array(100) });
    expectFailure(await parseDicomFile(file), 'corrupted');
  });

  it('reports a garbled meta header as corrupted', async () => {
    const bytes = writeDicom(imageElements());
    bytes.fill(0xee, 132, 200);
    expectFailure(await parseDicomFile(toFile(bytes, 'garbled.dcm')), 'corrupted');
  });

  it('reports instances without pixel data', async () => {
    const file = dicomFile({ pixelData: null, modality: 'SR', sopClassUID: '1.2.840.10008.5.1.4.1.1.88.11' });
    const result = await parseDicomFile(file);
    expectFailure(result, 'no-pixel-data');
    if (!result.ok) expect(result.detail).toBe('Modality: SR');
  });

  it('reports multi-frame images as unsupported', async () => {
    const file = dicomFile({
      pixelData: new Uint8Array(4 * 4 * 2 * 3),
      extra: [{ tag: 0x00280008, vr: 'IS', value: '3' }],
    });
    const result = await parseDicomFile(file);
    expectFailure(result, 'multi-frame');
    if (!result.ok) expect(result.message).toMatch(/3 frames/);
  });

  it('reports transfer syntaxes the image loader cannot decode', async () => {
    const file = dicomFile(
      { pixelData: null },
      { transferSyntaxUID: TS.Mpeg2, encapsulatedFrames: [new Uint8Array(32)] },
    );
    const result = await parseDicomFile(file);
    expectFailure(result, 'unsupported-transfer-syntax');
    if (!result.ok) expect(result.message).toMatch(/MPEG2/);
  });

  it('skips DICOMDIR index files', async () => {
    const file = dicomFile({ pixelData: null }, { mediaStorageSOPClassUID: '1.2.840.10008.1.3.10' }, 'DICOMDIR');
    expectFailure(await parseDicomFile(file), 'dicomdir');
  });
});
