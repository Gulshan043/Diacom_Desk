import type { IntakeFile } from '@/types/intake';
import { filesFromFileList } from './collectFiles';

/**
 * Opens the browser's file chooser and resolves with the chosen files, or an
 * empty array if the user cancels. Must be called from a user gesture.
 *
 * No `accept` filter is set: DICOM files frequently have no file extension.
 */
export function pickFiles({ directory = false }: { directory?: boolean } = {}): Promise<IntakeFile[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.webkitdirectory = directory;
    input.hidden = true;

    const finish = (files: IntakeFile[]) => {
      input.remove();
      resolve(files);
    };
    input.addEventListener('change', () => finish(filesFromFileList(input.files ?? [])), { once: true });
    input.addEventListener('cancel', () => finish([]), { once: true });

    document.body.append(input);
    input.click();
  });
}
