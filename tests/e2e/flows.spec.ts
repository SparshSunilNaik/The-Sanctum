import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { enterHome, goToRoom, openObject, readKv } from './helpers';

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
