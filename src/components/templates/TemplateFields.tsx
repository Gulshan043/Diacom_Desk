'use client';

import { ChevronDown } from 'lucide-react';
import { useId, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** The template form's controls: a label above, the error below. */

interface ShellProps {
  label: string;
  required?: boolean;
  error?: string;
  className?: string;
  children: (ids: { input: string; error: string | undefined }) => ReactNode;
}

function FieldShell({ label, required, error, className, children }: ShellProps) {
  const id = useId();
  const errorId = error ? `${id}-error` : undefined;
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-fg-muted">
        {label}
        {required && (
          <span aria-hidden className="text-danger">
            {' '}
            *
          </span>
        )}
      </label>
      {children({ input: id, error: errorId })}
      {error && (
        <p id={errorId} className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

const frame = (error: string | undefined, disabled: boolean | undefined) =>
  cn(
    'flex h-10 items-stretch overflow-hidden rounded-lg border bg-sunken transition-[border-color,box-shadow]',
    'focus-within:border-accent focus-within:shadow-[0_0_0_3px_var(--color-accent-soft)]',
    error ? 'border-danger/70' : 'border-line-strong',
    disabled ? 'opacity-70' : 'hover:border-fg-faint/50',
  );

interface TextFieldProps {
  label: string;
  value: string;
  onValue: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  maxLength?: number;
  className?: string;
}

export function TextField({ label, value, onValue, placeholder, required, disabled, error, maxLength, className }: TextFieldProps) {
  return (
    <FieldShell label={label} required={required} error={error} className={className}>
      {(ids) => (
        <div className={frame(error, disabled)}>
          <input
            id={ids.input}
            value={value}
            onChange={(event) => onValue(event.target.value)}
            placeholder={placeholder}
            disabled={disabled}
            maxLength={maxLength}
            required={required}
            aria-invalid={error ? true : undefined}
            aria-describedby={ids.error}
            className="min-w-0 flex-1 bg-transparent px-3 text-[13px] text-fg placeholder:text-fg-faint focus:outline-none disabled:cursor-default"
          />
        </div>
      )}
    </FieldShell>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectFieldProps {
  label: string;
  value: string;
  onValue: (value: string) => void;
  options: readonly SelectOption[];
  /** The empty choice's text; without it there is no empty choice. */
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  className?: string;
}

export function SelectField({ label, value, onValue, options, placeholder, required, disabled, error, className }: SelectFieldProps) {
  return (
    <FieldShell label={label} required={required} error={error} className={className}>
      {(ids) => (
        <div className={cn(frame(error, disabled), 'relative')}>
          <select
            id={ids.input}
            value={value}
            onChange={(event) => onValue(event.target.value)}
            disabled={disabled}
            required={required}
            aria-invalid={error ? true : undefined}
            aria-describedby={ids.error}
            className={cn(
              'min-w-0 flex-1 appearance-none bg-transparent pr-8 pl-3 text-[13px] focus:outline-none disabled:cursor-default',
              value ? 'text-fg' : 'text-fg-faint',
            )}
          >
            {placeholder !== undefined && <option value="">{placeholder}</option>}
            {options.map((option) => (
              <option key={option.value} value={option.value} className="bg-panel text-fg">
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDown
            aria-hidden
            className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-fg-muted"
            strokeWidth={1.75}
          />
        </div>
      )}
    </FieldShell>
  );
}

/**
 * A choice of a few, side by side (radio buttons): the chosen one is marked by
 * a thumb that slides to it. Arrow keys move the choice, as in any radio group.
 */
export function SegmentField<T extends string | boolean>({
  label,
  value,
  onValue,
  options,
  required,
  disabled,
  error,
  className,
}: {
  label: string;
  value: T;
  onValue: (value: T) => void;
  options: readonly { value: T; label: string }[];
  required?: boolean;
  disabled?: boolean;
  error?: string;
  className?: string;
}) {
  const labelId = useId();
  const errorId = useId();
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const chosen = options.findIndex((option) => option.value === value);
  const choose = (index: number) => {
    const next = (index + options.length) % options.length;
    const option = options[next];
    if (!option) return;
    onValue(option.value);
    buttons.current[next]?.focus();
  };
  return (
    <div className={cn('min-w-0', className)}>
      <span id={labelId} className="mb-1.5 block text-xs font-medium text-fg-muted">
        {label}
        {required && (
          <span aria-hidden className="text-danger">
            {' '}
            *
          </span>
        )}
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        aria-describedby={error ? errorId : undefined}
        aria-disabled={disabled || undefined}
        className={cn(
          'relative flex h-10 rounded-lg border bg-sunken p-1',
          error ? 'border-danger/70' : 'border-line-strong',
          disabled && 'opacity-70',
        )}
      >
        {chosen >= 0 && (
          <span
            aria-hidden
            className="absolute inset-y-1 left-1 rounded-md bg-accent shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none"
            style={{ width: `calc((100% - 0.5rem) / ${options.length})`, transform: `translateX(${chosen * 100}%)` }}
          />
        )}
        {options.map((option, index) => {
          const checked = index === chosen;
          return (
            <button
              key={String(option.value)}
              ref={(element) => {
                buttons.current[index] = element;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              // One stop in the tab order: the chosen option (the first when none is).
              tabIndex={checked || (chosen < 0 && index === 0) ? 0 : -1}
              disabled={disabled}
              onClick={() => onValue(option.value)}
              onKeyDown={(event) => {
                const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
                if (step === undefined) return;
                event.preventDefault();
                choose(index + step);
              }}
              className={cn(
                'relative z-10 flex-1 truncate rounded-md px-2 text-xs font-semibold transition-colors duration-200',
                'focus-visible:outline-2 focus-visible:outline-accent',
                checked ? 'text-accent-ink' : 'text-fg-muted enabled:hover:text-fg',
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      {error && (
        <p id={errorId} className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

const STATUS_OPTIONS = [
  { value: true, label: 'Active' },
  { value: false, label: 'In-Active' },
] as const;

/** Active / In-Active. */
export function StatusField({
  value,
  onValue,
  disabled,
}: {
  value: boolean;
  onValue: (active: boolean) => void;
  disabled?: boolean;
}) {
  return <SegmentField label="Status" required value={value} onValue={onValue} options={STATUS_OPTIONS} disabled={disabled} />;
}

/** A tick box in a tile: Is_Generic, Is_Institute. */
export function CheckTile({
  label,
  hint,
  checked,
  onChecked,
  disabled,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChecked: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label
      title={hint}
      className={cn(
        'flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-lg border border-line-strong bg-sunken px-3 text-[13px] text-fg',
        disabled ? 'opacity-70' : 'cursor-pointer hover:border-fg-faint/50',
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChecked(event.target.checked)}
        className="size-4 accent-[var(--color-accent)]"
      />
      <span className="truncate">{label}</span>
    </label>
  );
}
