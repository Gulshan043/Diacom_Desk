import { useSyncExternalStore } from 'react';

/**
 * The text of an Annotate arrow, asked for in the app's own dialog instead of
 * the browser's prompt(). Cornerstone's arrow tool asks through a callback;
 * the viewer's tool setup turns that into `requestAnnotationText`, and the
 * dialog shows the pending request and answers it.
 */
export interface AnnotationTextRequest {
  /** True when changing the text of an existing arrow. */
  editing: boolean;
  initial: string;
}

interface Pending extends AnnotationTextRequest {
  resolve: (text: string | null) => void;
}

/** Longest label kept; a label is drawn on one line next to its arrow. */
export const MAX_ANNOTATION_LENGTH = 200;

let pending: Pending | null = null;
const listeners = new Set<() => void>();

function publish(next: Pending | null): void {
  pending = next;
  for (const listener of listeners) listener();
}

/**
 * Shows the dialog and resolves with the trimmed text, or null when it was
 * cancelled or left empty. A newer request cancels one still open.
 */
export function requestAnnotationText(request: AnnotationTextRequest): Promise<string | null> {
  pending?.resolve(null);
  return new Promise((resolve) => publish({ ...request, resolve }));
}

/** The dialog's answer: the text, or null for Cancel. */
export function answerAnnotationText(text: string | null): void {
  const current = pending;
  if (!current) return;
  publish(null);
  const trimmed = text?.trim().slice(0, MAX_ANNOTATION_LENGTH) ?? '';
  current.resolve(trimmed || null);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The request the dialog should show, if any. */
export function useAnnotationTextRequest(): AnnotationTextRequest | null {
  return useSyncExternalStore(subscribe, () => pending, () => null);
}
