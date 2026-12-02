'use client';

import { useEffect, useId, useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';

/** Where a file imported into a master template goes. */
export type ImportTarget = 'header' | 'footer' | 'both';

interface ImportTargetDialogProps {
  /** The imported file's name; null while the dialog is closed. */
  fileName: string | null;
  /** The file's own page header and footer, for "both" (offered when it has either). */
  hasHeader: boolean;
  hasFooter: boolean;
  /** The chosen option (suggested first: both when the file has a page header or footer, else the open tab). */
  target: ImportTarget;
  onTarget: (target: ImportTarget) => void;
  onImport: (target: ImportTarget) => void;
  onCancel: () => void;
}

/**
 * Asks where a file imported into a master goes: Header Body, Footer Body, or
 * both from the file's own page header and footer. What the chosen documents
 * hold now is replaced, so this is also the confirmation. The native
 * <dialog>, as ConfirmDialog: Esc and a click outside cancel.
 */
export function ImportTargetDialog({ fileName, hasHeader, hasFooter, target, onTarget, onImport, onCancel }: ImportTargetDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const open = fileName !== null;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const options: { value: ImportTarget; label: string; detail: string }[] = [
    ...(hasHeader || hasFooter
      ? [
          {
            value: 'both' as const,
            label: 'Header Body and Footer Body',
            detail: [
              hasHeader ? 'Header Body gets the page header of the file' : 'The file has no page header: Header Body stays as it is',
              hasFooter ? 'Footer Body gets its page footer.' : 'it has no page footer: Footer Body stays as it is.',
            ].join('; '),
          },
        ]
      : []),
    { value: 'header', label: 'Header Body', detail: 'The text of the file, in the page header of reports.' },
    { value: 'footer', label: 'Footer Body', detail: 'The text of the file, in the page footer of reports.' },
  ];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
      className="m-auto w-[min(28rem,94vw)] flex-col overflow-hidden rounded-xl border border-line bg-panel p-0 text-fg shadow-2xl backdrop:bg-black/65 open:flex"
    >
      <form
        method="dialog"
        onSubmit={(event) => {
          event.preventDefault();
          onImport(target);
        }}
      >
        <div className="px-5 pt-5 pb-4">
          <h2 id={titleId} className="text-[15px] font-semibold break-words">
            Import &ldquo;{fileName}&rdquo; into
          </h2>
          <fieldset className="mt-3 grid gap-2">
            <legend className="sr-only">Import into</legend>
            {options.map((option) => (
              <label
                key={option.value}
                className={cn(
                  'flex cursor-pointer gap-3 rounded-lg border px-3 py-2.5 transition-colors',
                  target === option.value ? 'border-accent bg-accent-soft' : 'border-line-strong hover:border-fg-faint/50',
                )}
              >
                <input
                  type="radio"
                  name="import-target"
                  value={option.value}
                  checked={target === option.value}
                  onChange={() => onTarget(option.value)}
                  className="mt-0.5 size-4 shrink-0 accent-[var(--color-accent)]"
                />
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium text-fg">{option.label}</span>
                  <span className="block text-xs leading-relaxed text-fg-muted">{option.detail}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <p className="mt-3 text-xs text-fg-muted">What the chosen document holds now is replaced. Nothing is saved until you submit.</p>
        </div>
        <div className="flex justify-end gap-2 border-t border-line bg-raised/40 px-5 py-3">
          <Button type="button" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" autoFocus>
            Import
          </Button>
        </div>
      </form>
    </dialog>
  );
}
