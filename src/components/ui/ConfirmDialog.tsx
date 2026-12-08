'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { Button } from './Button';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  /** Danger: the confirm button is styled as destructive. */
  tone?: 'default' | 'danger';
  /** A third choice, between Cancel and the confirm button (Discard, beside Keep). */
  alternative?: { label: string; tone?: 'default' | 'danger'; onSelect: () => void };
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Asks before a step that loses work (discarding changes, deleting). The
 * native <dialog>: focus stays inside, Esc and a click outside cancel. Cancel
 * has the focus first, so Enter does not confirm by accident.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'default',
  alternative,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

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
      className="m-auto w-[min(26rem,94vw)] flex-col overflow-hidden rounded-xl border border-line bg-panel p-0 text-fg shadow-2xl backdrop:bg-black/65 open:flex"
    >
      <div className="px-5 pt-5 pb-4">
        <h2 id={titleId} className="text-[15px] font-semibold">
          {title}
        </h2>
        <div className="mt-2 text-[13px] leading-relaxed text-fg-muted">{children}</div>
      </div>
      <div className="flex justify-end gap-2 border-t border-line bg-raised/40 px-5 py-3">
        <Button autoFocus onClick={onCancel}>
          {cancelLabel}
        </Button>
        {alternative && (
          <Button
            className={alternative.tone === 'danger' ? 'text-danger hover:text-danger' : undefined}
            onClick={alternative.onSelect}
          >
            {alternative.label}
          </Button>
        )}
        <Button
          variant="primary"
          className={tone === 'danger' ? 'bg-danger text-black hover:bg-danger/85' : undefined}
          onClick={onConfirm}
        >
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  );
}
