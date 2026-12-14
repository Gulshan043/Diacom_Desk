'use client';

import {
  Bold,
  Check,
  CircleDot,
  FileDown,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  ListPlus,
  PencilLine,
  Printer,
  Redo2,
  ScrollText,
  SlidersHorizontal,
  Star,
  Trash2,
  Underline,
  Undo2,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import type { FormatCommand, FormatState } from '@/components/document/format';
import { cn } from '@/lib/cn';

/*
 * The report on a phone: the editor's ribbon and status bar give way to these
 * controls, sized for a finger (44px and more), each with its name.
 */

/** A press that leaves the focus (and so the keyboard) in the report. */
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault();

function InsertButton({
  icon: Icon,
  label,
  name,
  count,
  disabled,
  onClick,
}: {
  icon: LucideIcon;
  /** Shown under the icon. */
  label: string;
  /** Accessible name and tooltip. */
  name: string;
  count?: number;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={count === undefined ? name : `${name} (${count})`}
      title={name}
      disabled={disabled}
      onPointerDown={keepFocus}
      onClick={onClick}
      className={cn(
        'flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-xl border border-accent/40 bg-accent-soft px-1 py-1.5 text-accent-strong',
        'transition-colors active:bg-accent/25 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-45',
      )}
    >
      <span className="relative">
        <Icon aria-hidden className="size-5" strokeWidth={1.75} />
        {count !== undefined && (
          <span
            aria-hidden
            className="absolute -top-1.5 -right-3.5 min-w-4.5 rounded-full bg-accent px-1 text-center text-[10px] leading-4 font-semibold text-accent-ink tabular-nums"
          >
            {count}
          </span>
        )}
      </span>
      <span className="max-w-full truncate text-xs font-medium text-fg">{label}</span>
    </button>
  );
}

/**
 * What a radiologist adds to a report, under the header: the image on screen,
 * the study's key images, and its measurements, each with how many there are.
 */
export function ReportInsertBar({
  keyImages,
  measurements,
  disabled,
  onKeyImage,
  onKeyImages,
  onMeasurements,
}: {
  keyImages: number;
  measurements: number;
  disabled: boolean;
  onKeyImage: () => void;
  onKeyImages: () => void;
  onMeasurements: () => void;
}) {
  return (
    <div role="toolbar" aria-label="Add to the report" className="grid shrink-0 grid-cols-3 gap-2 border-b border-line p-2">
      <InsertButton icon={ImagePlus} label="Add image" name="Add the image on screen" disabled={disabled} onClick={onKeyImage} />
      <InsertButton icon={Star} label="Key images" name="Key images" count={keyImages} disabled={disabled} onClick={onKeyImages} />
      <InsertButton
        icon={ListPlus}
        label="Measurements"
        name="Add the measurements"
        count={measurements}
        disabled={disabled}
        onClick={onMeasurements}
      />
    </div>
  );
}

const FORMAT_BUTTONS: { command: FormatCommand; label: string; icon: LucideIcon; pressed?: keyof FormatState; enabled?: keyof FormatState }[] = [
  { command: 'undo', label: 'Undo', icon: Undo2, enabled: 'canUndo' },
  { command: 'redo', label: 'Redo', icon: Redo2, enabled: 'canRedo' },
  { command: 'bold', label: 'Bold', icon: Bold, pressed: 'bold' },
  { command: 'italic', label: 'Italic', icon: Italic, pressed: 'italic' },
  { command: 'underline', label: 'Underline', icon: Underline, pressed: 'underline' },
  { command: 'bullets', label: 'Bulleted list', icon: List, pressed: 'bullets' },
  { command: 'numbering', label: 'Numbered list', icon: ListOrdered, pressed: 'numbering' },
];

/** Undo and redo, then the formatting, then lists: groups with a line between. */
const GROUP_STARTS = new Set<FormatCommand>(['bold', 'bullets']);

function BarButton({
  label,
  icon: Icon,
  pressed,
  disabled,
  onClick,
}: {
  label: string;
  icon: LucideIcon;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onPointerDown={keepFocus}
      onClick={onClick}
      className={cn(
        'flex h-11 max-w-12 min-w-9 flex-1 items-center justify-center rounded-lg transition-colors',
        'focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-35',
        pressed ? 'bg-accent-soft text-accent-strong ring-1 ring-accent/50' : 'text-fg active:bg-raised',
      )}
    >
      <Icon aria-hidden className="size-5" strokeWidth={pressed ? 2.25 : 1.75} />
    </button>
  );
}

/**
 * The formatting a report needs, at the bottom of the screen (above the
 * keyboard where the browser allows): the buttons keep the keyboard open.
 * All tools shows the editor's full ribbon for the rest.
 */
export function ReportFormatBar({
  state,
  disabled,
  allTools,
  onFormat,
  onAllTools,
}: {
  state: FormatState;
  disabled: boolean;
  allTools: boolean;
  onFormat: (command: FormatCommand) => void;
  onAllTools: () => void;
}) {
  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="flex shrink-0 items-center gap-0.5 border-t border-line bg-panel px-1.5 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))]"
    >
      {FORMAT_BUTTONS.map(({ command, label, icon, pressed, enabled }) => (
        <div key={command} className="contents">
          {GROUP_STARTS.has(command) && <span aria-hidden className="mx-0.5 h-6 w-px shrink-0 bg-line" />}
          <BarButton
            label={label}
            icon={icon}
            pressed={pressed ? state[pressed] : undefined}
            disabled={disabled || (enabled ? !state[enabled] : false)}
            onClick={() => onFormat(command)}
          />
        </div>
      ))}
      <span aria-hidden className="mx-0.5 h-6 w-px shrink-0 bg-line" />
      <BarButton label="All tools" icon={SlidersHorizontal} pressed={allTools} disabled={disabled} onClick={onAllTools} />
    </div>
  );
}

function SheetAction({
  icon: Icon,
  label,
  hint,
  tone,
  checked,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  tone?: 'danger';
  /** A switch, on or off, rather than an action. */
  checked?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role={checked === undefined ? undefined : 'switch'}
      aria-checked={checked}
      onClick={onClick}
      className={cn(
        'flex min-h-14 w-full items-center gap-3 rounded-xl px-3 text-left transition-colors active:bg-raised',
        'focus-visible:outline-2 focus-visible:outline-accent',
        tone === 'danger' ? 'text-danger' : 'text-fg',
      )}
    >
      <Icon aria-hidden className={cn('size-5 shrink-0', tone === 'danger' ? 'text-danger' : 'text-accent')} strokeWidth={1.75} />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium">{label}</span>
        {hint && <span className="block text-xs text-fg-muted">{hint}</span>}
      </span>
      {checked !== undefined && (
        <span
          aria-hidden
          className={cn(
            'flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors',
            checked ? 'border-accent bg-accent' : 'border-line-strong bg-raised',
          )}
        >
          <span
            className={cn('size-5.5 rounded-full shadow-sm transition-transform', checked ? 'translate-x-5 bg-white' : 'bg-fg-muted')}
          />
        </span>
      )}
    </button>
  );
}

/**
 * The report's other actions on a phone, in a sheet from the bottom of the
 * screen: where the draft is, the report's name, the printed page's view,
 * printing (or a PDF), a Word file, and discarding it. A modal <dialog>: Esc,
 * a tap outside and Close put it away.
 */
export function ReportActionsSheet({
  open,
  onClose,
  name,
  defaultName,
  onName,
  templateEdited,
  pageView,
  onPageView,
  onPrint,
  onExport,
  onDiscard,
}: {
  open: boolean;
  onClose: () => void;
  name: string;
  defaultName: string;
  onName: (name: string) => void;
  /** Whether the report has been changed since its template was put in; null when it did not start from one. */
  templateEdited: boolean | null;
  pageView: boolean;
  onPageView: (pageView: boolean) => void;
  onPrint: () => void;
  onExport: () => void;
  onDiscard: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const nameId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  /** Closes the sheet, then acts: printing and the like open over the page, not over the sheet. */
  const then = (action: () => void) => () => {
    onClose();
    action();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      // The viewer's shortcuts are not for this sheet.
      onKeyDown={(event) => event.stopPropagation()}
      className={cn(
        'mx-0 mt-auto mb-0 max-h-[85dvh] w-full max-w-none overflow-y-auto rounded-t-2xl border border-b-0 border-line-strong bg-panel p-0 text-fg shadow-2xl',
        'backdrop:bg-black/60',
      )}
    >
      <div className="px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <span aria-hidden className="mx-auto mb-2 block h-1 w-10 rounded-full bg-line-strong" />
        <div className="flex items-center gap-2 px-1">
          <h2 id={titleId} className="flex-1 text-base font-semibold">
            Report
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="flex size-11 items-center justify-center rounded-full text-fg-muted active:bg-raised focus-visible:outline-2 focus-visible:outline-accent"
          >
            <X aria-hidden className="size-5" strokeWidth={1.75} />
          </button>
        </div>

        {/* Where the report is: nothing is stored, so printing or exporting keeps it. */}
        <div className="flex flex-wrap gap-1.5 px-1 pb-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-raised px-2.5 py-1 text-xs font-medium text-fg-muted">
            <CircleDot aria-hidden className="size-3.5" strokeWidth={2} />
            Draft kept in this tab
          </span>
          {templateEdited !== null && (
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full bg-raised px-2.5 py-1 text-xs font-medium',
                templateEdited ? 'text-warn' : 'text-fg-muted',
              )}
            >
              {templateEdited ? (
                <PencilLine aria-hidden className="size-3.5" strokeWidth={2} />
              ) : (
                <Check aria-hidden className="size-3.5" strokeWidth={2} />
              )}
              {templateEdited ? 'Edited' : 'Template unchanged'}
            </span>
          )}
        </div>

        <div className="px-1 pb-2">
          <label htmlFor={nameId} className="mb-1 block text-xs font-medium text-fg-muted">
            Report name, for printing and the Word file
          </label>
          <input
            id={nameId}
            value={name}
            placeholder={defaultName || 'Report name'}
            onChange={(event) => onName(event.target.value)}
            // An emptied name goes back to the patient's.
            onBlur={() => !name.trim() && onName(defaultName)}
            enterKeyHint="done"
            className="h-12 w-full rounded-xl border border-accent/60 bg-sunken px-3 text-base text-fg outline-none placeholder:text-fg-faint focus:border-accent focus:ring-1 focus:ring-accent"
          />
        </div>

        <div className="divide-y divide-line">
          <SheetAction
            icon={ScrollText}
            label="Page view"
            hint="The report as it prints, letterhead included"
            checked={pageView}
            onClick={then(() => onPageView(!pageView))}
          />
          <SheetAction icon={Printer} label="Print or save as PDF" hint="Choose Save as PDF in the print dialog" onClick={then(onPrint)} />
          <SheetAction icon={FileDown} label="Export Word file" hint=".docx, to edit or send" onClick={then(onExport)} />
          <SheetAction icon={Trash2} label="Discard report" hint="Start again from a blank report" tone="danger" onClick={then(onDiscard)} />
        </div>
      </div>
    </dialog>
  );
}
