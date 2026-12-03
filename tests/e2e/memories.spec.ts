import { expect, test, type Page } from '@playwright/test';
import { enterHome, openObject } from './helpers';

/** How many memories are stored on this device. */
function storedCount(page: Page) {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('sanctum');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const req = db.transaction('memories').objectStore('memories').count();
          req.onsuccess = () => {
            resolve(req.result);
            db.close();
          };
          req.onerror = () => reject(req.error);
        };
      }),
  );
}

/** A small landscape picture, drawn in the page so no file ships with the tests. */
async function picture(page: Page): Promise<Buffer> {
  const url = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 320;
    c.height = 200;
    const ctx = c.getContext('2d')!;
    const g = ctx.createLinearGradient(0, 0, 0, 200);
    g.addColorStop(0, '#8fb3d9');
    g.addColorStop(1, '#e8d2a8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 320, 200);
    ctx.fillStyle = '#4a5a48';
    ctx.beginPath();
    ctx.moveTo(0, 200);
    ctx.lineTo(120, 80);
    ctx.lineTo(220, 160);
    ctx.lineTo(320, 60);
    ctx.lineTo(320, 200);
    ctx.fill();
    return c.toDataURL('image/png');
  });
  return Buffer.from(url.split(',')[1], 'base64');
}

test('memory wall: examples hang, are arranged and edited, and come down', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  await enterHome(page, errors);
  await openObject(page, 'memories');
  await expect(page.getByTestId('memory-panel')).toBeVisible({ timeout: 30_000 });

  // Start from an empty wall if an earlier run left examples behind.
  if (await page.getByTestId('memory-demo-remove').isVisible()) await page.getByTestId('memory-demo-remove').click();
  await expect(page.getByTestId('memory-demo')).toBeVisible();
  await page.getByTestId('memory-demo').click();
  await expect(page.getByTestId('memory-demo-remove')).toBeVisible();
  const hung = await storedCount(page);
  expect(hung).toBeGreaterThanOrEqual(3);

  // Arrange: every piece is there; edit one and move it.
  await page.getByTestId('memory-arrange').click();
  await expect(page.getByTestId('memory-arrange-view')).toBeVisible();
  await expect(page.getByTestId('memory-piece')).toHaveCount(hung);
  const note = page.locator('[data-testid=memory-piece].kind-note').first();
  const before = (await note.boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
  await page.mouse.down();
  await page.mouse.move(before.x + before.width / 2 - 60, before.y + before.height / 2 + 20, { steps: 8 });
  await page.mouse.up();
  const after = (await note.boundingBox())!;
  expect(after.x).toBeLessThan(before.x - 30);
  await page.getByTestId('memory-text').fill('Moved by the test.');
  await page.getByTestId('memory-arrange-done').click();
  await expect(page.getByTestId('memory-arrange-view')).toBeHidden();

  // The edit was kept.
  await page.getByTestId('memory-arrange').click();
  await page.locator('[data-testid=memory-piece].kind-note').first().click();
  await expect(page.getByTestId('memory-text')).toHaveValue('Moved by the test.');
  await page.getByTestId('memory-arrange-done').click();

  // Take the examples down again: the wall is empty and nothing is stored.
  await page.getByTestId('memory-demo-remove').click();
  await expect(page.getByTestId('memory-demo')).toBeVisible();
  expect(await storedCount(page)).toBe(0);
  await page.getByTestId('memory-close').click();
  await expect(page.getByTestId('memory-panel')).toBeHidden();
  expect(errors).toEqual([]);
});

test('memory wall: a photo is kept, edited, survives a reload and is taken down', async ({ page }) => {
  test.setTimeout(240_000);
  await enterHome(page);
  await openObject(page, 'memories');
  await expect(page.getByTestId('memory-panel')).toBeVisible({ timeout: 30_000 });
  const start = await storedCount(page);

  await page.getByTestId('memory-add').click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('memory-add-photo').click();
  await (await chooser).setFiles({ name: 'ridge.png', mimeType: 'image/png', buffer: await picture(page) });
  await expect.poll(() => storedCount(page)).toBe(start + 1);

  // Name and date it in the editor.
  await page.getByTestId('memory-arrange').click();
  const photo = page.locator('[data-testid=memory-piece].kind-photo').last();
  await photo.click();
  const stamp = `Ridge ${Date.now()}`;
  await page.getByTestId('memory-title').fill(stamp);
  await page.getByTestId('memory-date').fill('2025-08-02');
  await page.getByTestId('memory-arrange-done').click();

  // Back after a reload: the photo is still there, with its title.
  await page.reload();
  await enterHome(page);
  await openObject(page, 'memories');
  await expect(page.getByTestId('memory-panel')).toBeVisible({ timeout: 30_000 });
  await page.getByTestId('memory-arrange').click();
  await expect(page.getByRole('dialog', { name: 'Arrange the memory wall' }).getByLabel(`Photo: ${stamp}`)).toBeVisible();

  // Take it down, with a confirmation.
  await page.getByLabel(`Photo: ${stamp}`).click();
  await page.getByTestId('memory-delete').click();
  await page.getByTestId('memory-confirm-delete').click();
  await expect(page.getByLabel(`Photo: ${stamp}`)).toHaveCount(0);
  await page.getByTestId('memory-arrange-done').click();
  expect(await storedCount(page)).toBe(start);
});
