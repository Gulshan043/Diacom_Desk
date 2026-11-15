'use client';

import { FileArchive, Files, FolderOpen } from 'lucide-react';
import { useRef, type ChangeEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { filesFromFileList } from '@/lib/intake/collectFiles';
import type { IntakeFile } from '@/types/intake';

interface FileChoosersProps {
  /** Called with the chosen files; never called when the chooser is cancelled. */
  onFiles: (files: IntakeFile[]) => void;
  disabled?: boolean;
}

/**
 * "Select files", "Select folder" and "Select ZIP": buttons that open the
 * browser's own choosers, one for each way local DICOM data arrives.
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

  return (
    <>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="primary" icon={Files} disabled={disabled} onClick={() => filesInput.current?.click()}>
          Select files
        </Button>
        <Button icon={FolderOpen} disabled={disabled} onClick={() => folderInput.current?.click()}>
          Select folder
        </Button>
        <Button icon={FileArchive} disabled={disabled} onClick={() => zipInput.current?.click()}>
          Select ZIP
        </Button>
      </div>

      {/* The browser's own choosers. No `accept` for files: DICOM files often have no extension. */}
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
