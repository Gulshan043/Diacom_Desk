'use client';

import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/Button';
import {
  MAX_ANNOTATION_LENGTH,
  answerAnnotationText,
  useAnnotationTextRequest,
} from '@/services/annotationTextService';

/**
 * Asks for the text of an Annotate arrow: after drawing one, or on a
 * double-click (double-tap) on it. Native <dialog>, so focus is trapped and
 * Esc cancels. Cancelling a new arrow removes it; cancelling an edit keeps
 * the old text.
 */
export function AnnotationTextDialog() {
  const request = useAnnotationTextRequest();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (request && !dialog.open) {
      dialog.showModal();
      inputRef.current?.select();
    }
    if (!request && dialog.open) dialog.close();
  }, [request]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="annotation-text-title"
      // Esc, or closing after an answer (then there is nothing left to answer).
      onClose={() => answerAnnotationText(null)}
      onClick={(event) => {
        if (event.target === event.currentTarget) answerAnnotationText(null);
      }}
      className="m-auto w-[min(26rem,92vw)] rounded-xl border border-line bg-panel p-0 text-fg shadow-2xl backdrop:bg-black/65"
    >
      {request && (
        <form
          // Re-mounted per request, so the field starts from that request's text.
          key={`${request.kind}:${request.editing}:${request.initial}`}
          className="flex flex-col gap-3 p-4"
          onSubmit={(event) => {
            event.preventDefault();
            answerAnnotationText(inputRef.current?.value ?? '');
          }}
        >
          <h2 id="annotation-text-title" className="text-sm font-semibold">
            {request.editing ? 'Edit annotation' : 'Add annotation'}
          </h2>
          <label className="flex flex-col gap-1.5 text-[12px] text-fg-muted">
            {request.kind === 'arrow' ? 'Text shown next to the arrow' : 'Text shown on the image'}
            <input
              ref={inputRef}
              autoFocus
              defaultValue={request.initial}
              maxLength={MAX_ANNOTATION_LENGTH}
              placeholder="e.g. Fracture line"
              className="h-9 rounded-md border border-line-strong bg-sunken px-2.5 text-[13px] text-fg placeholder:text-fg-faint focus-visible:outline-2 focus-visible:outline-accent"
            />
          </label>
          <p className="text-[11px] text-fg-faint">
            {request.editing
              ? 'To remove the annotation, use Erase or select it and press Delete.'
              : `Leave it empty or cancel to discard the ${request.kind === 'arrow' ? 'arrow' : 'text'}.`}
          </p>
          <div className="flex justify-end gap-2">
            <Button onClick={() => answerAnnotationText(null)}>Cancel</Button>
            <Button type="submit" variant="primary">
              {request.editing ? 'Save' : 'Add'}
            </Button>
          </div>
        </form>
      )}
    </dialog>
  );
}
