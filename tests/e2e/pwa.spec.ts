import { expect, test } from '@playwright/test';

// The service worker must be allowed for this one.
test.use({ serviceWorkers: 'allow' });

test('is installable: manifest and service worker resolve under the base path', async ({ page }) => {
  await page.goto('./');
  const manifestHref = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestHref).toBe('/The-Sanctum/manifest.webmanifest');
  const manifest = await (await page.request.get(manifestHref!)).json();
  expect(manifest.start_url).toBe('/The-Sanctum/');
  // The access gate's verifier ships, and is precached for offline launches.
  const verifier = await (await page.request.get('/The-Sanctum/auth/verifier.json')).json();
  expect(verifier.kdf).toBe('PBKDF2-SHA256');
  expect(Object.keys(verifier).sort()).toEqual(['hash', 'id', 'iterations', 'kdf', 'salt', 'version']);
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
