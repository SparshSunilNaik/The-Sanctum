import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { enterHome, goToRoom, openObject, readKv } from './helpers';

async function drawStroke(page: Page, from: [number, number], to: [number, number]) {
  const canvas = page.getByTestId('sketch-canvas');
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width * from[0], box.y + box.height * from[1]);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    await page.mouse.move(
      box.x + box.width * (from[0] + (to[0] - from[0]) * t),
      box.y + box.height * (from[1] + (to[1] - from[1]) * t),
    );
  }
  await page.mouse.up();
}

test('sketchbook: draw, undo, and find the page again after a reload', async ({ page }) => {
  await enterHome(page);
  await goToRoom(page, 'studio', 'Studio');
  await openObject(page, 'sketchbook');
  const canvas = page.getByTestId('sketch-canvas');
  await expect(canvas).toHaveAttribute('data-loaded', 'true');
  const before = Number(await canvas.getAttribute('data-strokes'));

  await drawStroke(page, [0.2, 0.3], [0.6, 0.5]);
  await page.getByTestId('tool-ink').click();
  await drawStroke(page, [0.3, 0.7], [0.8, 0.6]);
  await drawStroke(page, [0.1, 0.1], [0.2, 0.2]);
  await expect(canvas).toHaveAttribute('data-strokes', String(before + 3));
  await page.getByTestId('undo').click();
  await expect(canvas).toHaveAttribute('data-strokes', String(before + 2));

  // Pixels really changed on the page.
  const inked = await canvas.evaluate((c: HTMLCanvasElement) => {
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
    return n;
  });
  expect(inked).toBeGreaterThan(200);

  await page.getByTestId('sketch-close').click();
  await expect(page.getByTestId('sketchbook')).toBeHidden();

  await page.reload();
  await enterHome(page);
  // The last location is restored too.
  await expect(page.getByTestId('room-name')).toHaveText('Studio');
  await openObject(page, 'sketchbook');
  await expect(page.getByTestId('sketch-canvas')).toHaveAttribute('data-strokes', String(before + 2));
});

test('atmosphere settings persist across visits', async ({ page }) => {
  await enterHome(page);
  await page.getByTestId('dock-atmosphere').click();
  await page.getByTestId('time-night').click();
  await page.getByTestId('weather-snow').click();
  await expect(page.getByTestId('time-night')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('weather-snow')).toHaveAttribute('aria-pressed', 'true');
  // Wait until the preferences have actually reached IndexedDB.
  await expect
    .poll(async () => {
      const p = (await readKv(page, 'prefs')) as { time?: string; weather?: { snow?: boolean } } | undefined;
      return `${p?.time}/${p?.weather?.snow}`;
    })
    .toBe('night/true');
  await page.reload();
  await enterHome(page);
  await page.getByTestId('dock-atmosphere').click();
  await expect(page.getByTestId('time-night')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('weather-snow')).toHaveAttribute('aria-pressed', 'true');
  // Choosing rain turns snow off.
  await page.getByTestId('weather-rain').click();
  await expect(page.getByTestId('weather-snow')).toHaveAttribute('aria-pressed', 'false');
});

test('journal entries are saved locally and included in the backup export', async ({ page }) => {
  await enterHome(page);
  await goToRoom(page, 'bedroom', 'Bedroom');
  await openObject(page, 'journal');
  await page.getByTestId('journal-new').click();
  const text = `The valley was silver this morning ${Date.now()}`;
  await page.getByTestId('journal-body').fill(text);
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByTestId('journal-panel')).toBeHidden();

  await openObject(page, 'journal');
  await expect(page.getByTestId('journal-body')).toHaveValue(text);
  await page.getByRole('button', { name: 'Close' }).click();

  await page.getByTestId('dock-settings').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-backup').click()]);
  expect(download.suggestedFilename()).toMatch(/^sanctum-backup-\d{4}-\d{2}-\d{2}\.json$/);
  const backup = JSON.parse(await readFile((await download.path())!, 'utf8'));
  expect(backup.app).toBe('sanctum');
  expect(backup.version).toBe(2);
  expect(backup.journal.some((e: { pages: { text: string }[] }) => e.pages[0].text === text)).toBe(true);
});

test('reading list and fireplace respond to the owner', async ({ page }) => {
  await enterHome(page);
  await goToRoom(page, 'library', 'Library');
  await openObject(page, 'shelves');
  await page.getByTestId('book-title').fill('The Living Mountain');
  await page.getByTestId('book-add').click();
  await expect(page.getByTestId('book-list')).toContainText('The Living Mountain');
  await page.getByRole('button', { name: 'Close' }).click();

  await goToRoom(page, 'living', 'Living Room');
  await openObject(page, 'fireplace');
  const toggle = page.getByTestId('fire-toggle');
  const label = await toggle.textContent();
  await toggle.click();
  await expect(toggle).not.toHaveText(label!);
});

test('frame-rate overlay reports measurements', async ({ page }) => {
  await enterHome(page);
  await page.getByTestId('dock-settings').click();
  await page.getByTestId('toggle-fps').click();
  await expect(page.getByTestId('fps')).toContainText('fps');
  await expect(page.getByTestId('fps')).toContainText('draws');
});
