import { FolderInput } from 'lucide-react';

/** Shown while files are dragged over the window. Ignores pointer events. */
export function DropOverlay() {
  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-canvas/80 p-6 backdrop-blur-[2px]">
      <div className="flex w-full max-w-md flex-col items-center gap-3 rounded-xl border-2 border-dashed border-accent/70 bg-panel/90 px-8 py-12 text-center">
        <FolderInput aria-hidden className="size-8 text-accent" strokeWidth={1.5} />
        <p className="text-base font-medium">Drop to open DICOM files</p>
        <p className="text-xs text-fg-muted">Folders are searched recursively. Nothing is uploaded.</p>
      </div>
    </div>
  );
}
