'use client';

import { Eye, EyeOff, LoaderCircle, LockKeyhole, Mail, ShieldCheck, UserRound, X, type LucideIcon } from 'lucide-react';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { LogoMark } from '@/components/app/Logo';
import { Button, IconButton } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import {
  PASSWORD_MIN_LENGTH,
  hasErrors,
  passwordStrength,
  validateRegistration,
  validateSignIn,
  type FieldErrors,
  type RegistrationInput,
} from '@/lib/auth/validation';
import { register, signIn } from '@/services/authService';
import { useAuthStore, type AuthDialogMode } from '@/store/authStore';

type Fields = RegistrationInput;
const EMPTY: Fields = { name: '', email: '', password: '' };
const MODES: readonly AuthDialogMode[] = ['signIn', 'register'];

const COPY: Record<AuthDialogMode, { tab: string; title: string; intro: string; submit: string }> = {
  signIn: {
    tab: 'Sign in',
    title: 'Welcome back',
    intro: 'Sign in to see your saved study list.',
    submit: 'Sign in',
  },
  register: {
    tab: 'Create account',
    title: 'Create your account',
    intro: 'Keep your study list on this device between visits. Your images are never uploaded.',
    submit: 'Create account',
  },
};

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  label: string;
  icon: LucideIcon;
  value: string;
  onValue: (value: string) => void;
  error?: string;
  /** Shown under the field when there is no error. */
  note?: ReactNode;
  /** Content at the right edge of the input (the show-password button). */
  trailing?: ReactNode;
}

function Field({ label, icon: Icon, value, onValue, error, note, trailing, ...input }: FieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const below = error ?? note;
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-fg-muted">
        {label}
      </label>
      <div className="relative mt-1.5">
        <Icon
          aria-hidden
          strokeWidth={1.75}
          className={cn(
            'pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2',
            error ? 'text-danger' : 'text-fg-faint',
          )}
        />
        <input
          id={id}
          value={value}
          onChange={(event) => onValue(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={below ? noteId : undefined}
          className={cn(
            'h-10 w-full rounded-lg border bg-sunken pl-9 text-[13px] text-fg transition-[border-color,box-shadow] placeholder:text-fg-faint focus:outline-none',
            trailing ? 'pr-10' : 'pr-3',
            error
              ? 'border-danger/70 focus:border-danger focus:shadow-[0_0_0_3px_rgb(229_117_108/0.18)]'
              : 'border-line-strong hover:border-fg-faint/50 focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-soft)]',
          )}
          {...input}
        />
        {trailing && <div className="absolute inset-y-0 right-1 flex items-center">{trailing}</div>}
      </div>
      {below && (
        <div id={noteId} className={cn('mt-1.5 text-xs', error ? 'text-danger' : 'text-fg-faint')}>
          {below}
        </div>
      )}
    </div>
  );
}

const STRENGTH_COLORS = ['bg-danger', 'bg-danger', 'bg-warn', 'bg-accent', 'bg-ok'] as const;

/** Four bars and a word, while a new password is typed. */
function StrengthMeter({ password }: { password: string }) {
  const { score, label } = passwordStrength(password);
  return (
    <div className="flex items-center gap-2.5">
      <div aria-hidden className="grid flex-1 grid-cols-4 gap-1">
        {[1, 2, 3, 4].map((bar) => (
          <span
            key={bar}
            className={cn(
              'h-1 rounded-full transition-colors',
              bar <= Math.max(score, 1) ? STRENGTH_COLORS[score] : 'bg-line-strong',
            )}
          />
        ))}
      </div>
      <span className="w-16 text-right" aria-live="polite">
        <span className="sr-only">Password strength: </span>
        {label}
      </span>
    </div>
  );
}

/** The form: mounted only while the dialog is open, so nothing typed (a password least of all) outlives it. */
function AuthForm({ mode, panelId, tabId }: { mode: AuthDialogMode; panelId: string; tabId: string }) {
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors<Fields>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const copy = COPY[mode];
  const registering = mode === 'register';

  const set = (key: keyof Fields) => (value: string) => {
    setFields((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
    if (message) setMessage(null);
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const local = registering ? validateRegistration(fields) : validateSignIn(fields);
    setErrors(local);
    setMessage(null);
    if (hasErrors(local)) return;
    setPending(true);
    const result = registering
      ? await register(fields)
      : await signIn({ email: fields.email, password: fields.password });
    setPending(false);
    if (!result.ok) {
      setErrors(result.fields ?? {});
      setMessage(result.fields && hasErrors(result.fields) ? null : result.message);
    }
  };

  return (
    <form
      id={panelId}
      role="tabpanel"
      aria-labelledby={tabId}
      noValidate
      onSubmit={onSubmit}
      aria-busy={pending}
      className="space-y-4"
    >
      {registering && (
        <Field
          label="Name"
          icon={UserRound}
          value={fields.name}
          onValue={set('name')}
          error={errors.name}
          placeholder="Your name"
          autoComplete="name"
          autoFocus
        />
      )}
      <Field
        label="Email"
        icon={Mail}
        type="email"
        value={fields.email}
        onValue={set('email')}
        error={errors.email}
        placeholder="you@example.com"
        autoComplete="email"
        inputMode="email"
        autoFocus={!registering}
      />
      <Field
        label="Password"
        icon={LockKeyhole}
        type={showPassword ? 'text' : 'password'}
        value={fields.password}
        onValue={set('password')}
        error={errors.password}
        placeholder={registering ? `At least ${PASSWORD_MIN_LENGTH} characters` : 'Your password'}
        autoComplete={registering ? 'new-password' : 'current-password'}
        note={registering && fields.password ? <StrengthMeter password={fields.password} /> : undefined}
        trailing={
          <button
            type="button"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            aria-pressed={showPassword}
            title={showPassword ? 'Hide password' : 'Show password'}
            onClick={() => setShowPassword((shown) => !shown)}
            className="grid size-8 place-items-center rounded-md text-fg-faint transition-colors hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-accent"
          >
            {showPassword ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
          </button>
        }
      />

      {message && (
        <p
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger/10 px-3 py-2.5 text-xs leading-relaxed text-danger"
        >
          {message}
        </p>
      )}

      <Button type="submit" variant="primary" className="h-10 w-full rounded-lg text-[13px]" disabled={pending}>
        {pending && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
        {copy.submit}
      </Button>
    </form>
  );
}

/** Sign in and create account, in one modal. Uses the native <dialog>: focus trapping and Esc come for free. */
export function AuthDialog() {
  const mode = useAuthStore((s) => s.dialog);
  const openDialog = useAuthStore((s) => s.openDialog);
  const closeDialog = useAuthStore((s) => s.closeDialog);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const tabRefs = useRef<Partial<Record<AuthDialogMode, HTMLButtonElement | null>>>({});
  const baseId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (mode && !dialog.open) dialog.showModal();
    if (!mode && dialog.open) dialog.close();
  }, [mode]);

  const current: AuthDialogMode = mode ?? 'signIn';
  const copy = COPY[current];
  const tabId = (m: AuthDialogMode) => `${baseId}-tab-${m}`;
  const panelId = `${baseId}-panel`;

  // Arrow keys move between the two tabs, as in any tab list.
  const onTabKey = (event: KeyboardEvent) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next = current === 'signIn' ? 'register' : 'signIn';
    const target = event.key === 'Home' ? 'signIn' : event.key === 'End' ? 'register' : next;
    openDialog(target);
    tabRefs.current[target]?.focus();
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${baseId}-title`}
      onClose={closeDialog}
      onClick={(event) => {
        // A click on the backdrop targets the dialog element itself.
        if (event.target === event.currentTarget) closeDialog();
      }}
      className="m-auto w-[min(27rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line bg-panel p-0 text-fg shadow-[0_24px_64px_rgb(0_0_0/0.55)] backdrop:bg-black/70 backdrop:backdrop-blur-[2px]"
    >
      <IconButton icon={X} label="Close" className="absolute top-3 right-3" onClick={closeDialog} />

      <div className="px-7 pt-8 pb-6 max-sm:px-5">
        <div className="flex flex-col items-center text-center">
          <span className="grid size-12 place-items-center rounded-xl bg-accent-soft ring-1 ring-accent/25">
            <LogoMark className="size-7" />
          </span>
          <h2 id={`${baseId}-title`} className="mt-4 text-lg font-semibold tracking-tight">
            {copy.title}
          </h2>
          <p className="mt-1 max-w-xs text-[13px] leading-relaxed text-fg-muted">{copy.intro}</p>
        </div>

        <div
          role="tablist"
          aria-label="Account"
          onKeyDown={onTabKey}
          className="mt-6 grid grid-cols-2 gap-1 rounded-lg border border-line bg-sunken p-1"
        >
          {MODES.map((m) => {
            const selected = m === current;
            return (
              <button
                key={m}
                ref={(element) => {
                  tabRefs.current[m] = element;
                }}
                id={tabId(m)}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={panelId}
                tabIndex={selected ? 0 : -1}
                onClick={() => openDialog(m)}
                className={cn(
                  'h-8 rounded-md text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
                  selected ? 'bg-raised text-fg shadow-sm ring-1 ring-line-strong' : 'text-fg-muted hover:text-fg',
                )}
              >
                {COPY[m].tab}
              </button>
            );
          })}
        </div>

        <div className="mt-5">
          {/* Keyed by mode: switching tabs starts a clean form. */}
          {mode && <AuthForm key={mode} mode={mode} panelId={panelId} tabId={tabId(mode)} />}
        </div>
      </div>

      <p className="flex items-start gap-2 border-t border-line bg-sunken/60 px-7 py-3.5 text-[11px] leading-relaxed text-fg-faint max-sm:px-5">
        <ShieldCheck aria-hidden className="mt-px size-3.5 shrink-0 text-ok" strokeWidth={1.75} />
        Only your name, email and a hashed password are stored. Images and study lists stay in this browser.
      </p>
    </dialog>
  );
}
