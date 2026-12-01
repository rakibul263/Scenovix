import { expect, test } from '@playwright/test';

test.describe('Scenovix Authentication UI Flows', () => {
  test('renders customer, admin, and employee login pages with accessible controls', async ({
    page,
  }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
    await expect(page.getByLabel('Email or phone')).toBeVisible();
    await expect(page.getByLabel('Password', { exact: true })).toBeVisible();

    await page.goto('/admin/login');
    await expect(page.getByRole('heading', { name: 'Super Admin sign in' })).toBeVisible();
    await expect(page.getByText('Create an account')).toHaveCount(0);

    await page.goto('/employee/login');
    await expect(page.getByRole('heading', { name: 'Employee sign in' })).toBeVisible();
    await expect(page.getByText('Create an account')).toHaveCount(0);
  });

  test('toggles password visibility and validates registration fields', async ({ page }) => {
    await page.goto('/register');

    const passwordField = page.getByLabel('Password', { exact: true });
    await expect(passwordField).toHaveAttribute('type', 'password');

    await page.getByRole('button', { name: 'Show password' }).first().click();
    await expect(passwordField).toHaveAttribute('type', 'text');

    await page.getByRole('button', { name: 'Hide password' }).first().click();
    await expect(passwordField).toHaveAttribute('type', 'password');

    await page.getByLabel('Full name').fill('Alice Cinema');
    await page.getByLabel('Email address').fill('invalid-email');
    await passwordField.fill('weak');
    await page.getByLabel('Confirm password').fill('mismatch');
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(page.getByText('Please enter a valid email address')).toBeVisible();
    await expect(page.getByText('Password must be at least 8 characters')).toBeVisible();
    await expect(page.getByText('Passwords do not match')).toBeVisible();
  });

  test('redirects unauthenticated users from protected portal routes to portal login pages', async ({
    page,
  }) => {
    await page.goto('/account');
    await page.waitForURL('**/login');

    await page.goto('/admin');
    await page.waitForURL('**/admin/login');

    await page.goto('/employee');
    await page.waitForURL('**/employee/login');
  });

  test('completes customer login UI flow without storing tokens in localStorage', async ({
    page,
  }) => {
    await page.route('**/api/v1/auth/customer/login', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            accessToken: 'in-memory-jwt-token',
            expiresInSeconds: 600,
            csrfToken: 'csrf-token-value',
            user: {
              id: '11111111-1111-4111-8111-111111111111',
              email: 'alice@example.com',
              phone: null,
              status: 'ACTIVE',
              firstName: 'Alice',
              lastName: 'Cinema',
              displayName: 'Alice Cinema',
              emailVerifiedAt: null,
              roles: ['CUSTOMER'],
              permissions: ['booking.create'],
              assignedBranches: [],
              sessionId: '22222222-2222-4222-8222-222222222222',
              portal: 'CUSTOMER',
            },
          },
        }),
      });
    });

    await page.goto('/login');
    await page.getByLabel('Email or phone').fill('alice@example.com');
    await page.getByLabel('Password', { exact: true }).fill('Password!123');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await page.waitForURL('**/account');
    await expect(page.getByRole('main').getByText('Alice Cinema')).toBeVisible();

    const localStorageKeys = await page.evaluate(() => Object.keys(window.localStorage));
    expect(localStorageKeys).toEqual([]);
  });

  test('renders forgot-password and reset-password flows', async ({ page }) => {
    await page.goto('/forgot-password');
    await expect(page.getByRole('heading', { name: 'Forgot password' })).toBeVisible();

    await page.goto('/reset-password?token=sample-reset-token-1234567890');
    await expect(page.getByRole('heading', { name: 'Reset password' })).toBeVisible();
    await expect(page.getByLabel('Reset token')).toHaveValue('sample-reset-token-1234567890');
  });
});
