'use client';

import { ChevronDown, type LucideIcon } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/** The template form's controls: a label above, an icon cell at the left, the error below. */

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

function IconCell({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span aria-hidden className="flex w-10 shrink-0 items-center justify-center border-r border-line bg-raised text-fg-faint">
      <Icon className="size-4" strokeWidth={1.6} />
    </span>
  );
}

interface TextFieldProps {
  label: string;
  icon: LucideIcon;
  value: string;
  onValue: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string;
  maxLength?: number;
  className?: string;
}

export function TextField({ label, icon, value, onValue, placeholder, required, disabled, error, maxLength, className }: TextFieldProps) {
  return (
    <FieldShell label={label} required={required} error={error} className={className}>
      {(ids) => (
        <div className={frame(error, disabled)}>
          <IconCell icon={icon} />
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
  icon: LucideIcon;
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

export function SelectField({ label, icon, value, onValue, options, placeholder, required, disabled, error, className }: SelectFieldProps) {
  return (
    <FieldShell label={label} required={required} error={error} className={className}>
      {(ids) => (
        <div className={cn(frame(error, disabled), 'relative')}>
          <IconCell icon={icon} />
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

/** Active / In-Active, as a two-way switch. */
export function StatusField({
  value,
  onValue,
  disabled,
}: {
  value: boolean;
  onValue: (active: boolean) => void;
  disabled?: boolean;
}) {
  const labelId = useId();
  const option = (active: boolean, text: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={value === active}
      disabled={disabled}
      onClick={() => onValue(active)}
      className={cn(
        'flex-1 rounded-md text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-accent',
        value === active ? 'bg-accent text-accent-ink' : 'text-fg-muted enabled:hover:text-fg',
      )}
    >
      {text}
    </button>
  );
  return (
    <div className="min-w-0">
      <span id={labelId} className="mb-1.5 block text-xs font-medium text-fg-muted">
        Status
        <span aria-hidden className="text-danger">
          {' '}
          *
        </span>
      </span>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        className={cn('flex h-10 gap-1 rounded-lg border border-line-strong bg-sunken p-1', disabled && 'opacity-70')}
      >
        {option(true, 'Active')}
        {option(false, 'In-Active')}
      </div>
    </div>
  );
}

/** A tick box in a tile: Is_Generic, Is_Institute. */
export function CheckTile({
  label,
  hint,
  icon: Icon,
  checked,
  onChecked,
  disabled,
}: {
  label: string;
  hint: string;
  icon: LucideIcon;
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
      <Icon aria-hidden className="size-4 text-fg-faint" strokeWidth={1.6} />
      <span className="truncate">{label}</span>
    </label>
  );
}
