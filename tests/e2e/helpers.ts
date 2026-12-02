import { expect, type Page } from '@playwright/test';

/** Open the app and step through the welcome screen. */
export async function enterHome(page: Page, errors?: string[]) {
  if (errors) {
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
  }
  await page.goto('./');
  const enter = page.getByTestId('enter');
  await expect(enter).toBeEnabled({ timeout: 45_000 });
  await enter.click();
  await expect(page.getByTestId('room-name')).toBeVisible();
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
