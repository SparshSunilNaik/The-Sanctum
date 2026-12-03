import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { enterHome, goToRoom, openObject } from './helpers';

async function handwrite(page: Page) {
  const host = page.locator('.journal-ink .ink-host-inner');
  const box = (await host.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.6);
  await page.mouse.down();
  for (let i = 1; i <= 14; i++) await page.mouse.move(box.x + box.width * (0.2 + i * 0.04), box.y + box.height * (0.6 + Math.sin(i / 2) * 0.03));
  await page.mouse.up();
}

test('journal: typed and handwritten pages, tags, search, reading and delete', async ({ page }) => {
  test.setTimeout(240_000);
  await enterHome(page);
  await goToRoom(page, 'bedroom', 'Bedroom');
  await openObject(page, 'journal');
  await expect(page.getByTestId('journal-panel')).toBeVisible();

  await page.getByTestId('journal-new').click();
  const stamp = Date.now();
  await page.getByTestId('journal-title').fill(`Ridge ${stamp}`);
  await page.getByTestId('journal-body').fill('Fog in the valley, then sun on the snow.');
  await page.getByTestId('journal-tag-input').fill('walks');
  await page.getByTestId('journal-tag-input').press('Enter');
  await page.getByTestId('journal-bookmark').click();
  await expect(page.getByTestId('journal-bookmark')).toHaveAttribute('aria-pressed', 'true');

  // Handwriting on the same page.
  await page.getByTestId('journal-mode-draw').click();
  await handwrite(page);
  await expect(page.getByTestId('journal-page')).toHaveAttribute('data-ink', '1');

  // A second page.
  await page.getByTestId('journal-add-page').click();
  await expect(page.getByTestId('journal-page-count')).toHaveText('Page 2 of 2');
  await page.getByTestId('journal-mode-type').click();
  await page.getByTestId('journal-body').fill('Second page, written later.');

  // Close and come back: everything is still there.
  await page.getByTestId('journal-close').click();
  await expect(page.getByTestId('journal-panel')).toBeHidden();
  await page.reload();
  await enterHome(page);
  await openObject(page, 'journal');
  await page.getByTestId('journal-search').fill(`ridge ${stamp}`);
  await expect(page.getByTestId('journal-entry')).toHaveCount(1);
  await page.getByTestId('journal-entry').click();
  await expect(page.getByTestId('journal-title')).toHaveValue(`Ridge ${stamp}`);
  await expect(page.getByTestId('journal-page')).toHaveAttribute('data-ink', '1');
  await expect(page.getByTestId('journal-page-count')).toHaveText('Page 1 of 2');
  await page.getByTestId('journal-search').fill('#walks');
  await expect(page.getByTestId('journal-entry')).toHaveCount(1);
  await page.getByTestId('journal-search').fill('');
  await page.getByTestId('journal-filter-bookmarked').click();
  await expect(page.getByTestId('journal-entry').filter({ hasText: `Ridge ${stamp}` })).toHaveCount(1);
  await page.getByTestId('journal-filter-bookmarked').click();

  // Calendar marks today.
  await page.getByTestId('journal-calendar-toggle').click();
  await expect(page.getByTestId('journal-calendar').locator('.cal-day.has').first()).toBeVisible();

  // Reading mode is read-only.
  await page.getByTestId('journal-read').click();
  await expect(page.getByTestId('journal-body')).toHaveAttribute('readonly', '');
  await page.getByTestId('journal-read-exit').click();

  // Export this entry as a readable file.
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('journal-export-entry').click()]);
  const html = await readFile((await file.path())!, 'utf8');
  expect(html).toContain(`Ridge ${stamp}`);
  expect(html).toContain('Second page, written later.');

  // Delete asks first.
  await page.getByTestId('journal-delete').click();
  await page.getByTestId('journal-confirm-delete').click();
  await page.getByTestId('journal-search').fill(`ridge ${stamp}`);
  await expect(page.getByTestId('journal-entry')).toHaveCount(0);
});

test('journal: an untouched new entry is not kept', async ({ page }) => {
  await enterHome(page);
  await goToRoom(page, 'bedroom', 'Bedroom');
  await openObject(page, 'journal');
  const before = await page.getByTestId('journal-entry').count();
  await page.getByTestId('journal-new').click();
  await expect(page.getByTestId('journal-entry')).toHaveCount(before + 1);
  await page.getByTestId('journal-close').click();
  await openObject(page, 'journal');
  await expect(page.getByTestId('journal-entry')).toHaveCount(before);
});
