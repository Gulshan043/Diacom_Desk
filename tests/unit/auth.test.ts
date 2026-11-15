import { describe, expect, it } from 'vitest';
import {
  hasErrors,
  normalizeEmail,
  passwordStrength,
  stringField,
  validateRegistration,
  validateSignIn,
} from '@/lib/auth/validation';
import { hashPassword, verifyPassword } from '@/server/password';

describe('account validation', () => {
  it('accepts a complete registration', () => {
    expect(validateRegistration({ name: 'Ada', email: 'ada@example.com', password: 'long enough' })).toEqual({});
  });

  it('reports each missing or invalid field', () => {
    const errors = validateRegistration({ name: '  ', email: 'not-an-email', password: 'short' });
    expect(errors).toEqual({
      name: 'Enter your name.',
      email: 'Enter a valid email address.',
      password: 'Use at least 8 characters.',
    });
    expect(hasErrors(errors)).toBe(true);
  });

  it('needs an email and a password to sign in', () => {
    expect(validateSignIn({ email: '', password: '' })).toEqual({
      email: 'Enter your email address.',
      password: 'Enter your password.',
    });
  });

  it('compares emails without case or surrounding spaces', () => {
    expect(normalizeEmail('  Ada@Example.COM ')).toBe('ada@example.com');
  });

  it('reads only string fields from a request body', () => {
    expect(stringField({ email: 'a@b.co' }, 'email')).toBe('a@b.co');
    expect(stringField({ email: 42 }, 'email')).toBe('');
    expect(stringField(null, 'email')).toBe('');
  });
});

describe('password strength', () => {
  it('grades by length first, then the mix of characters', () => {
    expect(passwordStrength('short')).toEqual({ score: 0, label: 'Too short' });
    expect(passwordStrength('abcdefgh')).toEqual({ score: 1, label: 'Weak' });
    expect(passwordStrength('abcdefghijkl')).toEqual({ score: 2, label: 'Fair' });
    expect(passwordStrength('Abcdefghijk1')).toEqual({ score: 3, label: 'Good' });
    expect(passwordStrength('Abcdefghijk1!')).toEqual({ score: 4, label: 'Strong' });
    expect(passwordStrength('correct horse battery')).toEqual({ score: 3, label: 'Good' });
  });
});

describe('password hashing', () => {
  it('verifies the right password and rejects others', async () => {
    const stored = await hashPassword('correct horse battery');
    expect(stored).toMatch(/^scrypt\$32768\$8\$1\$[\w-]+\$[\w-]+$/);
    expect(await verifyPassword('correct horse battery', stored)).toBe(true);
    expect(await verifyPassword('correct horse batterY', stored)).toBe(false);
  });

  it('salts every hash', async () => {
    expect(await hashPassword('same')).not.toBe(await hashPassword('same'));
  });

  it('rejects malformed stored values', async () => {
    expect(await verifyPassword('anything', 'plain-text')).toBe(false);
  });
});
