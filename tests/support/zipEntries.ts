import { readZipEntries, type ZipEntry } from '@/lib/intake/zip';

/** The entries of an in-memory archive, as the import would list them. */
export function listZipEntries(zip: Uint8Array): Promise<ZipEntry[]> {
  return readZipEntries(new Blob([zip as BlobPart]));
}
