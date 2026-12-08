import { LoaderCircle } from 'lucide-react';

/**
 * Over the editor while a document is on its way (the editor loading, a
 * report starting from another template): a spinner and what is loading.
 * The spinner turns on the compositor, so it keeps turning while the editor
 * builds the page.
 */
export function EditorLoading({ label }: { label: string }) {
  return (
    <div role="status" className="absolute inset-0 z-20 flex items-center justify-center bg-panel/75">
      <span className="flex items-center gap-2 rounded-lg border border-line bg-panel px-3.5 py-2 text-[13px] text-fg-muted shadow-lg shadow-black/10">
        <LoaderCircle aria-hidden className="size-4 animate-spin text-accent motion-reduce:animate-none" strokeWidth={2} />
        {label}
      </span>
    </div>
  );
}
