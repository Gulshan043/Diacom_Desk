'use client';

import { Check, ChevronDown, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useAnchoredPopup } from '@/hooks/useAnchoredPopup';
import { cn } from '@/lib/cn';

export interface SelectOption {
  value: string;
  label: string;
}

/**
 * A dropdown list in the app's style, in place of a native <select> (whose
 * open list the operating system draws): a field showing the choice, or the
 * placeholder before one, that opens the list under it. ARIA's select-only
 * combobox: the focus stays on the field, which points at the highlighted
 * option.
 *
 * Keyboard: Down, Up, Enter, Space, Home, End or a letter open the list (a
 * letter at the next option starting with it); in the list Down, Up, Home,
 * End and letters move, Enter or Space chooses, Escape and Tab close without
 * choosing. Its keys never reach the viewer's shortcuts.
 *
 * The list is drawn in <body> (a container query box would otherwise place
 * it), in the light theme when the field is in one.
 */
export function Select({
  label,
  title,
  icon: Icon,
  placeholder,
  value,
  options,
  disabled = false,
  touch = false,
  onChange,
  className,
}: {
  /** Accessible name of the field and its list. */
  label: string;
  title?: string;
  icon?: LucideIcon;
  /** Shown while no option is chosen. */
  placeholder: string;
  value: string | null;
  options: readonly SelectOption[];
  disabled?: boolean;
  /** Sized for a finger (phones): a taller field and options, larger text. */
  touch?: boolean;
  /** Called with a different option's value only. */
  onChange: (value: string) => void;
  className?: string;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const optionId = (index: number) => `${id}-option-${index}`;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  /** Measured as the list opens: the field's width (the list's least) and whether it is in the light theme. */
  const [field, setField] = useState({ width: 0, light: false });
  const { anchorRef, popupRef, position, close } = useAnchoredPopup(open, () => setOpen(false), { alignStart: true });

  if (open && (disabled || options.length === 0)) setOpen(false);
  const selectedIndex = options.findIndex((option) => option.value === value);
  const activeIndex = Math.min(active, options.length - 1);
  const last = options.length - 1;

  const show = (index: number) => {
    const anchor = anchorRef.current;
    if (!anchor || options.length === 0) return;
    setField({ width: anchor.offsetWidth, light: anchor.closest('.theme-light') !== null });
    setActive(index);
    setOpen(true);
  };

  const choose = (index: number) => {
    const option = options[index];
    close(true);
    if (option && option.value !== value) onChange(option.value);
  };

  /** The next option after `from` whose label starts with `letter`, or -1. */
  const matching = (letter: string, from: number) => {
    const wanted = letter.toLocaleLowerCase();
    for (let step = 1; step <= options.length; step++) {
      const index = (from + step) % options.length;
      if (options[index]?.label.toLocaleLowerCase().startsWith(wanted)) return index;
    }
    return -1;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    // The viewer's shortcuts (arrows, letters…) are not for this field.
    event.stopPropagation();
    if (event.key === 'Tab') {
      if (open) close();
      return;
    }
    const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
    const letter = plain && event.key.length === 1 && event.key !== ' ' ? event.key : null;
    let next: number | undefined;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) next = Math.max(selectedIndex, 0);
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = last;
      else if (letter) next = matching(letter, selectedIndex);
      if (next === undefined || next < 0) return;
      // Also keeps Enter and Space from pressing the button, which would close the list again.
      event.preventDefault();
      show(next);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      choose(activeIndex);
      return;
    }
    const moves: Partial<Record<string, number>> = {
      ArrowDown: Math.min(activeIndex + 1, last),
      ArrowUp: Math.max(activeIndex - 1, 0),
      Home: 0,
      End: last,
    };
    next = moves[event.key] ?? (letter ? matching(letter, activeIndex) : undefined);
    if (next === undefined || next < 0) return;
    event.preventDefault();
    setActive(next);
  };

  // The highlighted option stays in view as the keyboard moves through a long list.
  useEffect(() => {
    if (open) document.getElementById(`${id}-option-${activeIndex}`)?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex, id]);

  const selected = options[selectedIndex];

  return (
    <div ref={anchorRef} className={cn('flex min-w-0', className)}>
      <button
        type="button"
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        title={title}
        disabled={disabled}
        onClick={() => (open ? close() : show(Math.max(selectedIndex, 0)))}
        onKeyDown={onKeyDown}
        className={cn(
          'flex w-full min-w-0 items-center border bg-panel text-left text-fg',
          touch ? 'h-11 gap-2 rounded-lg px-3 text-[15px]' : 'h-7 gap-1.5 rounded-md px-2 text-[13px]',
          'outline-none transition-colors disabled:cursor-default',
          // In the blue of the editor's chosen tab, a ring added while in use.
          open
            ? 'border-accent ring-1 ring-accent'
            : 'border-accent/60 enabled:hover:border-accent focus-visible:border-accent focus-visible:ring-1 focus-visible:ring-accent',
        )}
      >
        {Icon && <Icon aria-hidden className={cn('shrink-0 text-accent', touch ? 'size-4' : 'size-3.5')} strokeWidth={1.75} />}
        <span className={cn('min-w-0 flex-1 truncate', !selected && 'text-fg-muted')}>
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown
          aria-hidden
          className={cn('shrink-0 text-accent transition-transform', touch ? 'size-4' : 'size-3.5', open && 'rotate-180')}
          strokeWidth={2}
        />
      </button>
      {open &&
        createPortal(
          <div className={field.light ? 'theme-light' : undefined}>
            <div
              ref={popupRef}
              id={listId}
              role="listbox"
              aria-label={label}
              // A click on the list keeps the focus on the field.
              onMouseDown={(event) => event.preventDefault()}
              className={cn(
                'fixed z-50 max-w-[min(28rem,calc(100vw-1rem))] overflow-y-auto rounded-lg border border-line-strong bg-panel p-1',
                touch ? 'max-h-[60dvh]' : 'max-h-72',
                field.light ? 'shadow-xl shadow-black/15' : 'shadow-2xl shadow-black/60',
              )}
              style={{ ...position, minWidth: field.width }}
            >
              {options.map((option, index) => {
                const isSelected = index === selectedIndex;
                return (
                  <div
                    key={option.value}
                    id={optionId(index)}
                    role="option"
                    aria-selected={isSelected}
                    title={option.label}
                    onClick={() => choose(index)}
                    onMouseMove={() => index !== activeIndex && setActive(index)}
                    className={cn(
                      'flex cursor-pointer items-center gap-2 rounded-md',
                      touch ? 'min-h-11 px-3 py-2.5 text-[15px]' : 'px-2 py-1.5 text-[13px]',
                      // The chosen option tinted in blue and ticked; the others keep the tick's room, so the names line up.
                      isSelected
                        ? cn('font-medium text-accent-strong', index === activeIndex ? 'bg-accent/20' : 'bg-accent-soft')
                        : cn('text-fg', index === activeIndex && 'bg-hover'),
                    )}
                  >
                    <Check
                      aria-hidden
                      className={cn('shrink-0 text-accent', touch ? 'size-4' : 'size-3.5', !isSelected && 'invisible')}
                      strokeWidth={2.25}
                    />
                    <span className="min-w-0 truncate">{option.label}</span>
                  </div>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
