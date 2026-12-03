import { expect, type Page } from '@playwright/test';
import { createVerifier } from '../../scripts/verifier-lib.mjs';

/**
 * A door key made for the tests. The real verifier is never needed: every
 * page gets this one in its place, so the real password never appears here.
 */
export const TEST_ID = 'Sparsh';
export const TEST_PASSWORD = 'test-only-door-key';
export const TEST_VERIFIER = createVerifier(TEST_ID, TEST_PASSWORD, { iterations: 2000 });

export async function useTestKey(page: Page, verifier: unknown = TEST_VERIFIER) {
  await page.unroute('**/auth/verifier.json');
  await page.route('**/auth/verifier.json', (route) => route.fulfill({ json: verifier }));
}

export async function signIn(page: Page, id = TEST_ID, password = TEST_PASSWORD) {
  await expect(page.getByTestId('login-submit')).toBeEnabled({ timeout: 45_000 });
  await page.getByTestId('login-id').fill(id);
  await page.getByTestId('login-password').fill(password);
  await page.getByTestId('login-submit').click();
}

/** Open the app and come in through the front door (signing in if needed). */
export async function enterHome(page: Page, errors?: string[]) {
  if (errors) {
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
  }
  await useTestKey(page);
  await page.goto('./');
  const form = page.getByTestId('login-form');
  const enter = page.getByTestId('enter');
  await expect(form.or(enter)).toBeVisible({ timeout: 45_000 });
  if (await form.isVisible()) {
    await signIn(page);
  } else {
    await expect(enter).toBeEnabled({ timeout: 45_000 });
    await enter.click();
  }
  await expect(page.getByTestId('room-name')).toBeVisible({ timeout: 30_000 });
}

export async function goToRoom(page: Page, room: string, name: string) {
  await page.getByTestId('dock-rooms').click();
  await page.getByTestId(`room-${room}`).click();
  await expect(page.getByTestId('room-name')).toHaveText(name, { timeout: 30_000 });
  // Let the flight settle before interacting.
  await page.waitForTimeout(500);
}

export async function openObject(page: Page, id: string) {
  await page.getByTestId('dock-rooms').click();
  await page.getByTestId(`object-${id}`).click();
}

/** Read a value from the app's IndexedDB key-value store. */
export function readKv(page: Page, key: string) {
  return page.evaluate(
    (k) =>
      new Promise<unknown>((resolve, reject) => {
        const open = indexedDB.open('sanctum');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const req = db.transaction('kv').objectStore('kv').get(k);
          req.onsuccess = () => {
            resolve(req.result);
            db.close();
          };
          req.onerror = () => reject(req.error);
        };
      }),
    key,
  );
}
