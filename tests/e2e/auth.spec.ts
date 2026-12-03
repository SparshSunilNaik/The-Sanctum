import { expect, test } from '@playwright/test';
import { createVerifier } from '../../scripts/verifier-lib.mjs';
import { signIn, TEST_PASSWORD, useTestKey } from './helpers';

test.beforeEach(async ({ page }) => {
  await useTestKey(page);
});

test('the front door stays shut for a wrong password', async ({ page }) => {
  await page.goto('./');
  await signIn(page, 'Sparsh', 'not-the-key');
  await expect(page.getByTestId('login-error')).toContainText('isn’t the key');
  await expect(page.getByTestId('login-form')).toBeVisible();
  await expect(page.getByTestId('login-password')).toHaveValue('');
  await expect(page.getByTestId('room-name')).toHaveCount(0);
  // A wrong ID with the right password fails just the same.
  await signIn(page, 'someone-else', TEST_PASSWORD);
  await expect(page.getByTestId('login-error')).toContainText('isn’t the key');
  expect(await page.evaluate(() => localStorage.getItem('sanctum.session'))).toBeNull();
});

test('signing in opens the door, says welcome home, and is remembered until sign-out', async ({ page }) => {
  await page.goto('./');
  await signIn(page, 'sparsh', TEST_PASSWORD);
  await expect(page.getByTestId('welcome-home')).toHaveText('Welcome home', { timeout: 30_000 });
  await expect(page.getByTestId('room-name')).toBeVisible();

  // The remembered session holds no secret.
  const stored = await page.evaluate(() => localStorage.getItem('sanctum.session'));
  expect(stored).toBeTruthy();
  expect(stored).not.toContain(TEST_PASSWORD);

  // Reload: remembered, so a single Enter instead of the form.
  await page.reload();
  await expect(page.getByTestId('enter')).toBeEnabled({ timeout: 45_000 });
  await expect(page.getByTestId('login-form')).toHaveCount(0);
  await page.getByTestId('enter').click();
  await expect(page.getByTestId('room-name')).toBeVisible({ timeout: 30_000 });

  // Sign out from Settings: back to a locked door.
  await page.getByTestId('dock-settings').click();
  await page.getByTestId('sign-out').click();
  await expect(page.getByTestId('login-form')).toBeVisible({ timeout: 45_000 });
  expect(await page.evaluate(() => localStorage.getItem('sanctum.session'))).toBeNull();
});

test('changing the password signs remembered devices out', async ({ page }) => {
  await page.goto('./');
  await signIn(page);
  await expect(page.getByTestId('room-name')).toBeVisible({ timeout: 30_000 });
  await useTestKey(page, createVerifier('Sparsh', 'a-brand-new-key', { iterations: 2000 }));
  await page.reload();
  await expect(page.getByTestId('login-form')).toBeVisible({ timeout: 45_000 });
});

test('nothing inside is reachable from the doorstep', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('login-form')).toBeVisible({ timeout: 45_000 });
  await expect(page.getByTestId('dock-rooms')).toHaveCount(0);
  // Taps on the scene behind the door do nothing.
  await page.mouse.click(900, 500);
  await page.waitForTimeout(800);
  await expect(page.getByTestId('room-name')).toHaveCount(0);
});
