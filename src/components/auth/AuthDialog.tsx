'use client';

import { LoaderCircle, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FormEvent, type InputHTMLAttributes } from 'react';
import { Button, IconButton } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import {
  PASSWORD_MIN_LENGTH,
  hasErrors,
  validateRegistration,
  validateSignIn,
  type FieldErrors,
  type RegistrationInput,
} from '@/lib/auth/validation';
import { register, signIn } from '@/services/authService';
import { useAuthStore, type AuthDialogMode } from '@/store/authStore';

type Fields = RegistrationInput;
const EMPTY: Fields = { name: '', email: '', password: '' };

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  label: string;
  value: string;
  onValue: (value: string) => void;
  error?: string;
  hint?: string;
}

function Field({ label, value, onValue, error, hint, ...input }: FieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-fg">
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(event) => onValue(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? noteId : undefined}
        className={cn(
          'mt-1.5 h-9 w-full rounded-md border bg-sunken px-3 text-[13px] text-fg placeholder:text-fg-faint focus:outline-none',
          error ? 'border-danger/70 focus:border-danger' : 'border-line-strong focus:border-accent',
        )}
        {...input}
      />
      {note && (
        <p id={noteId} className={cn('mt-1 text-xs', error ? 'text-danger' : 'text-fg-faint')}>
          {note}
        </p>
      )}
    </div>
  );
}

const COPY: Record<AuthDialogMode, { title: string; intro: string; submit: string; switchPrompt: string; switchTo: string }> = {
  signIn: {
    title: 'Sign in',
    intro: 'Sign in to keep your study list on this device.',
    submit: 'Sign in',
    switchPrompt: 'New here?',
    switchTo: 'Create an account',
  },
  register: {
    title: 'Create account',
    intro: 'An account lets you keep your study list on this device. Your images are never uploaded.',
    submit: 'Create account',
    switchPrompt: 'Already have an account?',
    switchTo: 'Sign in',
  },
};

/** The form: mounted only while the dialog is open, so nothing typed (a password least of all) outlives it. */
function AuthForm({ mode }: { mode: AuthDialogMode }) {
  const openDialog = useAuthStore((s) => s.openDialog);
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors<Fields>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const copy = COPY[mode];

  const set = (key: keyof Fields) => (value: string) => {
    setFields((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const switchMode = () => {
    setErrors({});
    setMessage(null);
    openDialog(mode === 'signIn' ? 'register' : 'signIn');
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending) return;
    const local = mode === 'register' ? validateRegistration(fields) : validateSignIn(fields);
    setErrors(local);
    setMessage(null);
    if (hasErrors(local)) return;
    setPending(true);
    const result =
      mode === 'register' ? await register(fields) : await signIn({ email: fields.email, password: fields.password });
    setPending(false);
    if (!result.ok) {
      setErrors(result.fields ?? {});
      setMessage(result.fields && hasErrors(result.fields) ? null : result.message);
    }
  };

  return (
    <form noValidate onSubmit={onSubmit} aria-busy={pending} className="space-y-4 px-6 pt-5 pb-6">
      {mode === 'register' && (
        <Field label="Name" value={fields.name} onValue={set('name')} error={errors.name} autoComplete="name" autoFocus />
      )}
      <Field
        label="Email"
        type="email"
        value={fields.email}
        onValue={set('email')}
        error={errors.email}
        autoComplete="email"
        inputMode="email"
        autoFocus={mode === 'signIn'}
      />
      <Field
        label="Password"
        type="password"
        value={fields.password}
        onValue={set('password')}
        error={errors.password}
        hint={mode === 'register' ? `At least ${PASSWORD_MIN_LENGTH} characters.` : undefined}
        autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
      />

      {message && (
        <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">
          {message}
        </p>
      )}

      <Button type="submit" variant="primary" className="h-9 w-full" disabled={pending}>
        {pending && <LoaderCircle aria-hidden className="size-4 animate-spin" />}
        {copy.submit}
      </Button>

      <p className="text-center text-xs text-fg-muted">
        {copy.switchPrompt}{' '}
        <button
          type="button"
          onClick={switchMode}
          className="font-medium text-accent hover:text-accent-strong focus-visible:outline-2 focus-visible:outline-accent"
        >
          {copy.switchTo}
        </button>
      </p>
    </form>
  );
}

/** Sign in and create account, in one modal. Uses the native <dialog>: focus trapping and Esc come for free. */
export function AuthDialog() {
  const mode = useAuthStore((s) => s.dialog);
  const closeDialog = useAuthStore((s) => s.closeDialog);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (mode && !dialog.open) dialog.showModal();
    if (!mode && dialog.open) dialog.close();
  }, [mode]);

  const copy = COPY[mode ?? 'signIn'];
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="auth-title"
      onClose={closeDialog}
      onClick={(event) => {
        // A click on the backdrop targets the dialog element itself.
        if (event.target === event.currentTarget) closeDialog();
      }}
      className="m-auto w-[min(26rem,92vw)] rounded-xl border border-line bg-panel p-0 text-fg shadow-2xl backdrop:bg-black/65"
    >
      <div className="flex items-start justify-between gap-3 px-6 pt-5">
        <div>
          <h2 id="auth-title" className="text-base font-semibold">
            {copy.title}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-fg-muted">{copy.intro}</p>
        </div>
        <IconButton icon={X} label="Close" className="-mt-1 -mr-2" onClick={closeDialog} />
      </div>
      {mode && <AuthForm mode={mode} />}
    </dialog>
  );
}
