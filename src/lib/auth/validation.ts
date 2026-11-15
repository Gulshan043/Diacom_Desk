/**
 * Rules for account fields, shared by the sign-in form and the API so both
 * give the same answer. Pure: no server or browser APIs.
 */

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 200;
export const NAME_MAX_LENGTH = 80;
const EMAIL_MAX_LENGTH = 254;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The signed-in user, as the browser sees it. */
export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

export interface RegistrationInput {
  name: string;
  email: string;
  password: string;
}

export interface SignInInput {
  email: string;
  password: string;
}

export type FieldErrors<T> = Partial<Record<keyof T, string>>;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function validateEmail(email: string): string | undefined {
  const value = normalizeEmail(email);
  if (!value) return 'Enter your email address.';
  if (value.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(value)) return 'Enter a valid email address.';
  return undefined;
}

export function validateRegistration(input: RegistrationInput): FieldErrors<RegistrationInput> {
  const errors: FieldErrors<RegistrationInput> = {};
  const name = input.name.trim();
  if (!name) errors.name = 'Enter your name.';
  else if (name.length > NAME_MAX_LENGTH) errors.name = `Use at most ${NAME_MAX_LENGTH} characters.`;
  const email = validateEmail(input.email);
  if (email) errors.email = email;
  if (input.password.length < PASSWORD_MIN_LENGTH) {
    errors.password = `Use at least ${PASSWORD_MIN_LENGTH} characters.`;
  } else if (input.password.length > PASSWORD_MAX_LENGTH) {
    errors.password = `Use at most ${PASSWORD_MAX_LENGTH} characters.`;
  }
  return errors;
}

export function validateSignIn(input: SignInInput): FieldErrors<SignInInput> {
  const errors: FieldErrors<SignInInput> = {};
  const email = validateEmail(input.email);
  if (email) errors.email = email;
  if (!input.password) errors.password = 'Enter your password.';
  return errors;
}

export const hasErrors = (errors: object): boolean => Object.keys(errors).length > 0;

export interface PasswordStrength {
  /** 0: too short to use; 1 to 4: weak to strong. */
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Too short' | 'Weak' | 'Fair' | 'Good' | 'Strong';
}

/**
 * A rough guide shown while choosing a password: length counts most, then
 * the mix of lower case, upper case, digits and symbols. Advice only; the
 * one rule enforced is the minimum length.
 */
export function passwordStrength(password: string): PasswordStrength {
  if (password.length < PASSWORD_MIN_LENGTH) return { score: 0, label: 'Too short' };
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((pattern) => pattern.test(password)).length;
  let score = 1;
  if (password.length >= 12) score += 1;
  if (kinds >= 3) score += 1;
  if (password.length >= 16 || (password.length >= 12 && kinds === 4)) score += 1;
  const labels = { 1: 'Weak', 2: 'Fair', 3: 'Good', 4: 'Strong' } as const;
  const clamped = Math.min(score, 4) as keyof typeof labels;
  return { score: clamped, label: labels[clamped] };
}

/** Reads a JSON body field as a string; anything else counts as empty. */
export const stringField = (body: unknown, key: string): string => {
  const value = typeof body === 'object' && body !== null ? (body as Record<string, unknown>)[key] : undefined;
  return typeof value === 'string' ? value : '';
};
