import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { enterHome, goToRoom, openObject } from './helpers';

async function drawStroke(page: Page, from: [number, number], to: [number, number]) {
  const surface = page.locator('.ink-host-inner');
  const box = (await surface.boundingBox())!;
  await page.mouse.move(box.x + box.width * from[0], box.y + box.height * from[1]);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    await page.mouse.move(box.x + box.width * (from[0] + (to[0] - from[0]) * t), box.y + box.height * (from[1] + (to[1] - from[1]) * t));
  }
  await page.mouse.up();
}

test('studio: draw, undo, layers, export and find the canvas after a reload', async ({ page }) => {
  test.setTimeout(240_000);
  await enterHome(page);
  await goToRoom(page, 'studio', 'Studio');
  await openObject(page, 'sketchbook');
  await expect(page.getByTestId('studio')).toBeVisible();
  await page.getByTestId('studio-new').click();
  const wrap = page.locator('.studio-surface-wrap');
  await expect(wrap).toHaveAttribute('data-objects', '0');

  await page.getByTestId('ink-pen').click();
  await drawStroke(page, [0.2, 0.3], [0.6, 0.5]);
  await page.getByTestId('ink-marker').click();
  await drawStroke(page, [0.3, 0.7], [0.8, 0.6]);
  await page.getByTestId('ink-shape').click();
  await drawStroke(page, [0.1, 0.1], [0.25, 0.25]);
  await expect(wrap).toHaveAttribute('data-objects', '3');
  await page.getByTestId('ink-undo').click();
  await expect(wrap).toHaveAttribute('data-objects', '2');
  await page.getByTestId('ink-redo').click();
  await expect(wrap).toHaveAttribute('data-objects', '3');

  // Pixels really changed.
  const inked = await page.getByTestId('ink-canvas').evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let dark = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 300) dark++;
    return dark;
  });
  expect(inked).toBeGreaterThan(200);

  // A second layer, and the canvas gets a name.
  await page.getByTestId('studio-layers').click();
  await page.getByTestId('layer-add').click();
  await expect(page.getByTestId('layer-row')).toHaveCount(2);
  await page.getByTestId('studio-layers').click();
  await page.getByTestId('studio-name').fill('Valley plan');
  await page.getByTestId('studio-name').press('Enter');

  // Paper pattern.
  await page.getByTestId('studio-paper').click();
  await page.getByTestId('bg-grid').click();
  await expect(page.getByTestId('bg-grid')).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('studio-paper').click();

  // PNG export.
  const [png] = await Promise.all([page.waitForEvent('download'), (async () => {
    await page.getByRole('button', { name: 'Export' }).click();
    await page.getByTestId('export-png').click();
  })()]);
  expect(png.suggestedFilename()).toBe('valley-plan.png');
  const bytes = await readFile((await png.path())!);
  expect(bytes.subarray(1, 4).toString()).toBe('PNG');

  await page.getByTestId('studio-close').click();
  await expect(page.getByTestId('studio')).toBeHidden();

  await page.reload();
  await enterHome(page);
  await expect(page.getByTestId('room-name')).toHaveText('Studio');
  await openObject(page, 'sketchbook');
  const card = page.getByTestId('studio-card').filter({ hasText: 'Valley plan' });
  await expect(card).toHaveCount(1);
  await card.getByRole('button', { name: 'Open Valley plan' }).click();
  await expect(wrap).toHaveAttribute('data-objects', '3');
  await page.getByTestId('studio-layers').click();
  await expect(page.getByTestId('layer-row')).toHaveCount(2);
  await page.getByTestId('studio-layers').click();

  // Back to the shelf, delete with confirmation.
  await page.getByTestId('studio-back').click();
  await card.getByTestId('studio-delete').click();
  await card.getByTestId('studio-confirm-delete').click();
  await expect(page.getByTestId('studio-card').filter({ hasText: 'Valley plan' })).toHaveCount(0);
});

test('studio: the house stops rendering while the studio is open', async ({ page }) => {
  await enterHome(page);
  await goToRoom(page, 'studio', 'Studio');
  await openObject(page, 'sketchbook');
  await expect(page.getByTestId('studio')).toBeVisible();
  await expect(page.getByTestId('dock-rest')).toBeHidden();
  await page.getByTestId('studio-close').click();
  await expect(page.getByTestId('dock-rest')).toBeVisible();
});
