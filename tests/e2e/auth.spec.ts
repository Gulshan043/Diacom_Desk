import { expect, test, type Page } from '@playwright/test';
import { chooseFiles, newAccount, openApp, sampleFiles, signUp } from './helpers';

/**
 * Accounts: create one, sign out, sign in again, and the errors on the way.
 * The test server uses a throwaway in-memory MongoDB (scripts/e2e-server.ts).
 */

const header = (page: Page) => page.getByRole('banner');
const dialog = (page: Page, name: string) => page.getByRole('dialog', { name });
const rememberSwitch = (page: Page) => page.getByRole('switch', { name: /Remember studies on this device/ });

test.describe('accounts', () => {
  test('offers an account after files are added, once, to signed-out users', async ({ page }) => {
    await openApp(page, { signInPrompt: true });
    await chooseFiles(page, sampleFiles('phantom-ct'));
    const prompt = dialog(page, 'Keep your studies for next time');
    await expect(prompt).toBeVisible();
    await prompt.getByRole('button', { name: 'Create account' }).click();
    await expect(dialog(page, 'Create your account')).toBeVisible();
    await expect(prompt).toBeHidden();
  });

  test('opens the study without signing in', async ({ page }) => {
    await openApp(page, { signInPrompt: true });
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await dialog(page, 'Keep your studies for next time').getByRole('button', { name: 'Open without signing in' }).click();
    await expect(page.getByTestId('stack-viewport')).toBeVisible({ timeout: 45_000 });
  });

  test('does not offer an account to a signed-in user', async ({ page }) => {
    await signUp(page);
    await openApp(page, { signInPrompt: true });
    await chooseFiles(page, sampleFiles('phantom-ct'));
    await expect(dialog(page, 'Keep your studies for next time')).toBeHidden();
  });

  test('creates an account, signs out and signs in again', async ({ page }) => {
    const account = newAccount('Ada Lovelace');
    await openApp(page);
    await expect(rememberSwitch(page)).toHaveCount(0);

    await header(page).getByRole('button', { name: 'Create account' }).click();
    const register = dialog(page, 'Create your account');
    await register.getByLabel('Name').fill(account.name);
    await register.getByLabel('Email').fill(account.email);
    await register.getByLabel('Password', { exact: true }).fill('short');
    await register.getByRole('button', { name: 'Create account' }).click();
    await expect(register.getByLabel('Password', { exact: true })).toHaveAttribute('aria-invalid', 'true');
    await expect(register).toContainText('Use at least 8 characters.');

    await register.getByLabel('Password', { exact: true }).fill(account.password);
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
    const signIn = dialog(page, 'Welcome back');
    await signIn.getByLabel('Email').fill(account.email.toUpperCase());
    await signIn.getByLabel('Password', { exact: true }).fill('not the password');
    await signIn.getByRole('button', { name: 'Sign in' }).click();
    await expect(signIn.getByRole('alert')).toHaveText('The email or password is incorrect.');
    await signIn.getByLabel('Password', { exact: true }).fill(account.password);
    await signIn.getByRole('button', { name: 'Sign in' }).click();
    await expect(signIn).toBeHidden();
    await expect(header(page).getByRole('button', { name: 'Account: Ada Lovelace' })).toBeVisible();
  });

  test('refuses a second account with the same email', async ({ page }) => {
    const account = await signUp(page, newAccount('First Owner'));
    await page.context().clearCookies();
    await openApp(page);

    await header(page).getByRole('button', { name: 'Create account' }).click();
    const register = dialog(page, 'Create your account');
    await register.getByLabel('Name').fill('Second Owner');
    await register.getByLabel('Email').fill(account.email);
    await register.getByLabel('Password', { exact: true }).fill('another good password');
    await register.getByRole('button', { name: 'Create account' }).click();
    await expect(register).toContainText('An account with this email already exists.');
    await expect(register.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');

    // The tabs switch between the two forms inside the same dialog.
    await register.getByRole('tab', { name: 'Sign in' }).click();
    const signIn = dialog(page, 'Welcome back');
    await expect(signIn.getByRole('tab', { name: 'Sign in' })).toHaveAttribute('aria-selected', 'true');
    await expect(signIn.getByLabel('Name')).toHaveCount(0);

    // Show password reveals what was typed.
    await signIn.getByLabel('Password', { exact: true }).fill('visible now');
    await signIn.getByRole('button', { name: 'Show password' }).click();
    await expect(signIn.getByLabel('Password', { exact: true })).toHaveAttribute('type', 'text');
  });

  test('rejects account requests from other sites', async ({ page }) => {
    const response = await page.request.post('/api/auth/login', {
      data: newAccount(),
      headers: { Origin: 'https://evil.example' },
    });
    expect(response.status()).toBe(403);
  });
});
