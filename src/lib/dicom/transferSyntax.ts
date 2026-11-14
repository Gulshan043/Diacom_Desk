/**
 * Transfer syntaxes and whether the Cornerstone DICOM image loader can display
 * them. The supported set mirrors the decoder switch in
 * @cornerstonejs/dicom-image-loader (decodeImageFrameWorker.js, v5.17), minus
 * Deflated Explicit VR Little Endian: the decoder lists it, but in v5 local
 * files are parsed by dcmjs (via @cornerstonejs/metadata), which does not
 * inflate the data set, so no pixel data is found. Verified in the browser.
 */

interface TransferSyntaxInfo {
  name: string;
  supported: boolean;
  /** Pixel data is stored natively (not encapsulated in fragments). */
  native: boolean;
  /** The data set after the file meta header is deflate-compressed. */
  deflated?: boolean;
}

const TRANSFER_SYNTAXES: Record<string, TransferSyntaxInfo> = {
  '1.2.840.10008.1.2': { name: 'Implicit VR Little Endian', supported: true, native: true },
  '1.2.840.10008.1.2.1': { name: 'Explicit VR Little Endian', supported: true, native: true },
  '1.2.840.10008.1.2.2': { name: 'Explicit VR Big Endian', supported: true, native: true },
  '1.2.840.10008.1.2.1.99': {
    name: 'Deflated Explicit VR Little Endian',
    supported: false,
    native: true,
    deflated: true,
  },
  '1.2.840.10008.1.2.1.98': { name: 'Encapsulated Uncompressed Explicit VR Little Endian', supported: true, native: false },
  '1.2.840.10008.1.2.8.1': { name: 'Deflated Image Frame Compression', supported: true, native: false },
  '1.2.840.10008.1.2.5': { name: 'RLE Lossless', supported: true, native: false },
  '1.2.840.10008.1.2.4.50': { name: 'JPEG Baseline (Process 1)', supported: true, native: false },
  '1.2.840.10008.1.2.4.51': { name: 'JPEG Extended (Process 2 & 4)', supported: true, native: false },
  '1.2.840.10008.1.2.4.53': { name: 'JPEG Spectral Selection, Non-Hierarchical (Retired)', supported: true, native: false },
  '1.2.840.10008.1.2.4.55': { name: 'JPEG Full Progression, Non-Hierarchical (Retired)', supported: true, native: false },
  '1.2.840.10008.1.2.4.57': { name: 'JPEG Lossless, Non-Hierarchical (Process 14)', supported: true, native: false },
  '1.2.840.10008.1.2.4.70': { name: 'JPEG Lossless, First-Order Prediction', supported: true, native: false },
  '1.2.840.10008.1.2.4.80': { name: 'JPEG-LS Lossless', supported: true, native: false },
  '1.2.840.10008.1.2.4.81': { name: 'JPEG-LS Near-Lossless', supported: true, native: false },
  '1.2.840.10008.1.2.4.90': { name: 'JPEG 2000 Lossless', supported: true, native: false },
  '1.2.840.10008.1.2.4.91': { name: 'JPEG 2000', supported: true, native: false },
  '1.2.840.10008.1.2.4.201': { name: 'High-Throughput JPEG 2000 Lossless', supported: true, native: false },
  '1.2.840.10008.1.2.4.202': { name: 'High-Throughput JPEG 2000 Lossless (RPCL)', supported: true, native: false },
  '1.2.840.10008.1.2.4.203': { name: 'High-Throughput JPEG 2000', supported: true, native: false },
  '3.2.840.10008.1.2.4.96': { name: 'High-Throughput JPEG 2000 (pre-standard)', supported: true, native: false },
  '1.2.840.10008.1.2.4.110': { name: 'JPEG XL Lossless', supported: true, native: false },
  '1.2.840.10008.1.2.4.111': { name: 'JPEG XL JPEG Recompression', supported: true, native: false },
  '1.2.840.10008.1.2.4.112': { name: 'JPEG XL', supported: true, native: false },

  // Recognised but not decodable by the image loader.
  '1.2.840.10008.1.2.4.52': { name: 'JPEG Extended (Process 3 & 5) (Retired)', supported: false, native: false },
  '1.2.840.10008.1.2.4.54': { name: 'JPEG Spectral Selection (Process 7 & 9) (Retired)', supported: false, native: false },
  '1.2.840.10008.1.2.4.56': { name: 'JPEG Full Progression (Process 11 & 13) (Retired)', supported: false, native: false },
  '1.2.840.10008.1.2.4.58': { name: 'JPEG Lossless, Hierarchical (Retired)', supported: false, native: false },
  '1.2.840.10008.1.2.4.92': { name: 'JPEG 2000 Part 2 Multi-component Lossless', supported: false, native: false },
  '1.2.840.10008.1.2.4.93': { name: 'JPEG 2000 Part 2 Multi-component', supported: false, native: false },
  '1.2.840.10008.1.2.4.94': { name: 'JPIP Referenced', supported: false, native: false },
  '1.2.840.10008.1.2.4.95': { name: 'JPIP Referenced Deflate', supported: false, native: false },
  '1.2.840.10008.1.2.4.100': { name: 'MPEG2 Main Profile / Main Level', supported: false, native: false },
  '1.2.840.10008.1.2.4.101': { name: 'MPEG2 Main Profile / High Level', supported: false, native: false },
  '1.2.840.10008.1.2.4.102': { name: 'MPEG-4 AVC/H.264 High Profile', supported: false, native: false },
  '1.2.840.10008.1.2.4.103': { name: 'MPEG-4 AVC/H.264 BD-compatible High Profile', supported: false, native: false },
  '1.2.840.10008.1.2.4.104': { name: 'MPEG-4 AVC/H.264 High Profile for 2D Video', supported: false, native: false },
  '1.2.840.10008.1.2.4.105': { name: 'MPEG-4 AVC/H.264 High Profile for 3D Video', supported: false, native: false },
  '1.2.840.10008.1.2.4.106': { name: 'MPEG-4 AVC/H.264 Stereo High Profile', supported: false, native: false },
  '1.2.840.10008.1.2.4.107': { name: 'HEVC/H.265 Main Profile', supported: false, native: false },
  '1.2.840.10008.1.2.4.108': { name: 'HEVC/H.265 Main 10 Profile', supported: false, native: false },
  '1.2.840.10008.1.2.6.1': { name: 'RFC 2557 MIME Encapsulation (Retired)', supported: false, native: false },
  '1.2.840.10008.1.2.6.2': { name: 'XML Encoding (Retired)', supported: false, native: false },
};

export const DEFLATED_EXPLICIT_VR_LITTLE_ENDIAN = '1.2.840.10008.1.2.1.99';

export function getTransferSyntaxName(uid: string): string {
  return TRANSFER_SYNTAXES[uid]?.name ?? 'Unknown transfer syntax';
}

export function isTransferSyntaxSupported(uid: string): boolean {
  return TRANSFER_SYNTAXES[uid]?.supported ?? false;
}

/** True when pixel data is stored natively, so its byte length can be checked. */
export function isNativePixelEncoding(uid: string): boolean {
  return TRANSFER_SYNTAXES[uid]?.native ?? false;
}

export function isDeflatedTransferSyntax(uid: string): boolean {
  return TRANSFER_SYNTAXES[uid]?.deflated ?? false;
}
