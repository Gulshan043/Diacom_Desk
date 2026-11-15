'use client';

import { FileArchive, Files, FolderOpen } from 'lucide-react';
import { useRef, type ChangeEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { filesFromFileList } from '@/lib/intake/collectFiles';
import { filesFromHandles, pickDirectory, pickFileHandles, supportsFileSystemAccess } from '@/lib/sources/fsAccess';
import type { ImportOptions } from '@/services/intakeService';
import { useViewerStore } from '@/store/viewerStore';
import type { IntakeFile } from '@/types/intake';

interface FileChoosersProps {
  /** Called with the chosen files; never called when the chooser is cancelled. */
  onFiles: (files: IntakeFile[], options?: ImportOptions) => void;
  disabled?: boolean;
}

/**
 * "Select files", "Select folder" and "Select ZIP": buttons that open the
 * browser's own choosers, one for each way local DICOM data arrives.
 *
 * Where the File System Access API exists (Chrome, Edge), the choosers return
 * handles: the import can then be reopened in place after a reload, without
 * copying any file. Elsewhere (Firefox, Safari) file inputs are used and the
 * files are available for this session only.
 */
export function FileChoosers({ onFiles, disabled }: FileChoosersProps) {
  const filesInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const zipInput = useRef<HTMLInputElement>(null);

  const onChoose = (event: ChangeEvent<HTMLInputElement>) => {
    const files = filesFromFileList(event.currentTarget.files ?? []);
    // Clear the input, so choosing the same files again still fires a change.
    event.currentTarget.value = '';
    if (files.length > 0) onFiles(files);
  };

  const fromHandles = async (pick: () => Promise<FileSystemHandle[]>) => {
    try {
      const roots = await pick();
      if (roots.length === 0) return;
      const files = await filesFromHandles(roots);
      if (files.length > 0) {
        onFiles(files, { roots, name: roots.length === 1 ? roots[0]!.name : `${roots.length} files` });
      }
    } catch (error) {
      console.error('[DICOM Desk] Could not read the chosen files', error);
      useViewerStore.getState().setError({
        title: 'The files could not be read',
        message: 'The browser did not allow reading the chosen files or folder. Please try again.',
      });
    }
  };

  const choose = (kind: 'files' | 'folder' | 'zip') => {
    if (supportsFileSystemAccess()) {
      void fromHandles(async () => {
        if (kind === 'folder') {
          const directory = await pickDirectory();
          return directory ? [directory] : [];
        }
        return pickFileHandles({ zip: kind === 'zip' });
      });
      return;
    }
    ({ files: filesInput, folder: folderInput, zip: zipInput })[kind].current?.click();
  };

  return (
    <>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="primary" icon={Files} disabled={disabled} onClick={() => choose('files')}>
          Select files
        </Button>
        <Button icon={FolderOpen} disabled={disabled} onClick={() => choose('folder')}>
          Select folder
        </Button>
        <Button icon={FileArchive} disabled={disabled} onClick={() => choose('zip')}>
          Select ZIP
        </Button>
      </div>

      {/* Fallback choosers. No `accept` for files: DICOM files often have no extension. */}
      <input ref={filesInput} type="file" multiple hidden onChange={onChoose} />
      <input
        ref={(input) => {
          folderInput.current = input;
          if (input) input.webkitdirectory = true;
        }}
        type="file"
        hidden
        onChange={onChoose}
      />
      <input
        ref={zipInput}
        type="file"
        multiple
        hidden
        accept=".zip,application/zip,application/x-zip-compressed"
        onChange={onChoose}
      />
    </>
  );
}
