import { Check, Circle, LoaderCircle, Save, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';

/** Whether the document in the editor is saved: shown in its status bar. */
export type SaveState = 'new' | 'unsaved' | 'saving' | 'saved' | 'draft';

const STATES: Record<SaveState, { icon: LucideIcon; label: string; title: string; className?: string }> = {
  new: { icon: Circle, label: 'Not saved', title: 'This document has never been saved.' },
  unsaved: { icon: Circle, label: 'Unsaved changes', title: 'There are changes that are not saved yet.', className: 'text-warn' },
  saving: { icon: LoaderCircle, label: 'Saving…', title: 'Saving.' },
  saved: { icon: Check, label: 'Saved', title: 'All changes are saved.', className: 'text-ok' },
  draft: {
    icon: Circle,
    label: 'Draft kept in this tab',
    title: 'The draft is kept while the study is open in this tab, never stored. Print it or export it (File) to keep it.',
  },
};

/** A badge, then a Save button at the end of the status bar when `onSave` is given. */
export function EditorStatus({
  state,
  onSave,
  canSave = false,
  saveLabel = 'Save',
}: {
  state: SaveState;
  onSave?: () => void;
  canSave?: boolean;
  /** The Save button's name and tooltip. */
  saveLabel?: string;
}) {
  const { icon: Icon, label, title, className } = STATES[state];
  return (
    <>
      <span
        role="status"
        title={title}
        className={cn(
          'inline-flex h-6 min-w-0 items-center gap-1.5 rounded-md bg-raised px-2 text-xs font-semibold text-fg-muted',
          className,
        )}
      >
        <Icon aria-hidden className={cn('size-3 shrink-0', state === 'saving' && 'animate-spin')} strokeWidth={2.25} />
        <span className="truncate">{label}</span>
      </span>
      {onSave && (
        <button
          type="button"
          aria-label={saveLabel}
          title={saveLabel}
          disabled={!canSave}
          onClick={onSave}
          className="ml-auto inline-flex size-7 shrink-0 items-center justify-center rounded-md bg-accent text-accent-ink transition-colors hover:bg-accent-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-45"
        >
          <Save aria-hidden className="size-4" strokeWidth={1.75} />
        </button>
      )}
    </>
  );
}
