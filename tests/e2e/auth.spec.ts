import { expect, test, type Page } from '@playwright/test';
import { newAccount, openApp, signUp } from './helpers';

/**
 * Accounts: create one, sign out, sign in again, and the errors on the way.
 * The test server uses a throwaway in-memory MongoDB (scripts/e2e-server.ts).
 */

const header = (page: Page) => page.getByRole('banner');
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name });
const rememberSwitch = (page: Page) => page.getByRole('switch', { name: /Remember studies on this device/ });

test.describe('accounts', () => {
  test('creates an account, signs out and signs in again', async ({ page }) => {
    const account = newAccount('Ada Lovelace');
    await openApp(page);
    await expect(rememberSwitch(page)).toHaveCount(0);

    await header(page).getByRole('button', { name: 'Create account' }).click();
    const register = dialog(page, 'Create account');
    await register.getByLabel('Name').fill(account.name);
    await register.getByLabel('Email').fill(account.email);
    await register.getByLabel('Password').fill('short');
    await register.getByRole('button', { name: 'Create account' }).click();
    await expect(register.getByLabel('Password')).toHaveAttribute('aria-invalid', 'true');
    await expect(register).toContainText('Use at least 8 characters.');

    await register.getByLabel('Password').fill(account.password);
    await register.getByRole('button', { name: 'Create account' }).click();
    await expect(register).toBeHidden();
    await expect(header(page).getByRole('button', { name: 'Account: Ada Lovelace' })).toBeVisible();
    await expect(rememberSwitch(page)).toBeChecked();

    // The session survives a reload.
    await openApp(page);
    await expect(header(page).getByRole('button', { name: 'Account: Ada Lovelace' })).toBeVisible();

    await header(page).getByRole('button', { name: 'Account: Ada Lovelace' }).click();
    await expect(page.getByRole('menu', { name: 'Account' })).toContainText(account.email);
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(header(page).getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
    await expect(rememberSwitch(page)).toHaveCount(0);
    await openApp(page);
    await expect(header(page).getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();

    // A wrong password, then the right one.
    await header(page).getByRole('button', { name: 'Sign in', exact: true }).click();
    const signIn = dialog(page, 'Sign in');
    await signIn.getByLabel('Email').fill(account.email.toUpperCase());
    await signIn.getByLabel('Password').fill('not the password');
    await signIn.getByRole('button', { name: 'Sign in' }).click();
    await expect(signIn.getByRole('alert')).toHaveText('The email or password is incorrect.');
    await signIn.getByLabel('Password').fill(account.password);
    await signIn.getByRole('button', { name: 'Sign in' }).click();
    await expect(signIn).toBeHidden();
    await expect(header(page).getByRole('button', { name: 'Account: Ada Lovelace' })).toBeVisible();
  });

  test('refuses a second account with the same email', async ({ page }) => {
    const account = await signUp(page, newAccount('First Owner'));
    await page.context().clearCookies();
    await openApp(page);

    await header(page).getByRole('button', { name: 'Create account' }).click();
    const register = dialog(page, 'Create account');
    await register.getByLabel('Name').fill('Second Owner');
    await register.getByLabel('Email').fill(account.email);
    await register.getByLabel('Password').fill('another good password');
    await register.getByRole('button', { name: 'Create account' }).click();
    await expect(register).toContainText('An account with this email already exists.');
    await expect(register.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');

    // From here, switching to Sign in keeps the dialog open.
    await register.getByRole('button', { name: 'Sign in' }).click();
    await expect(dialog(page, 'Sign in')).toBeVisible();
  });

  test('rejects account requests from other sites', async ({ page }) => {
    const response = await page.request.post('/api/auth/login', {
      data: newAccount(),
      headers: { Origin: 'https://evil.example' },
    });
    expect(response.status()).toBe(403);
  });
});
