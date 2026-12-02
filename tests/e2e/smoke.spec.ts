import { expect, test } from '@playwright/test';
import { enterHome, goToRoom } from './helpers';

test('opens the house, renders WebGL and travels between rooms', async ({ page }) => {
  const errors: string[] = [];
  await enterHome(page, errors);
  await expect(page.getByTestId('room-name')).toHaveText('Living Room');
  const hasGl = await page.evaluate(() => {
    const c = document.querySelector('canvas');
    return !!c && c.width > 0 && !!(c.getContext('webgl2') || c.getContext('webgl'));
  });
  expect(hasGl).toBe(true);
  await goToRoom(page, 'studio', 'Studio');
  await goToRoom(page, 'terrace', 'Terrace');
  expect(errors.filter((e) => !/favicon/i.test(e))).toEqual([]);
});

test('is installable: manifest and service worker resolve under the base path', async ({ page }) => {
  await page.goto('./');
  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestHref).toBe('/The-Sanctum/manifest.webmanifest');
  const manifest = await (await page.request.get(manifestHref!)).json();
  expect(manifest.start_url).toBe('/The-Sanctum/');
  for (const icon of manifest.icons) {
    const res = await page.request.get(`/The-Sanctum/${icon.src}`);
    expect(res.status()).toBe(200);
  }
  const scope = await page.evaluate(async () => {
    const reg = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((r) => setTimeout(() => r(null), 20_000)),
    ]);
    return reg ? reg.scope : null;
  });
  expect(scope).toMatch(/\/The-Sanctum\/$/);
});
