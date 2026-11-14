'use client';

import { useEffect, useRef, useState } from 'react';
import { dragHasFiles, filesFromDataTransfer } from '@/lib/intake/collectFiles';
import type { IntakeFile } from '@/types/intake';

/**
 * Makes the whole window a drop target for files and folders.
 * Returns true while files are being dragged over the window.
 */
export function useWindowFileDrop(onDrop: (files: IntakeFile[]) => void, enabled = true): boolean {
  const [isDragging, setIsDragging] = useState(false);
  const onDropRef = useRef(onDrop);

  useEffect(() => {
    onDropRef.current = onDrop;
  }, [onDrop]);

  useEffect(() => {
    // dragenter/dragleave fire for every child element; count to know when
    // the pointer has really left the window.
    let depth = 0;

    const handleDragEnter = (event: DragEvent) => {
      if (!dragHasFiles(event)) return;
      event.preventDefault();
      depth++;
      if (enabled) setIsDragging(true);
    };

    const handleDragOver = (event: DragEvent) => {
      if (!dragHasFiles(event)) return;
      // Required for the drop event to fire.
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = enabled ? 'copy' : 'none';
    };

    const handleDragLeave = (event: DragEvent) => {
      if (!dragHasFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setIsDragging(false);
    };

    const handleDrop = (event: DragEvent) => {
      if (!dragHasFiles(event)) return;
      // Always prevent the browser from navigating to the dropped file.
      event.preventDefault();
      depth = 0;
      setIsDragging(false);
      if (!enabled || !event.dataTransfer) return;
      // Read the DataTransfer synchronously, before the event ends.
      void filesFromDataTransfer(event.dataTransfer).then((files) => {
        if (files.length > 0) onDropRef.current(files);
      });
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);
    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, [enabled]);

  return isDragging && enabled;
}
