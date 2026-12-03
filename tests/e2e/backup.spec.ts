import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { enterHome, openObject } from './helpers';

const PASSPHRASE = 'test only lantern phrase';

async function noteValues(page: Page) {
  return page.getByTestId('ws-note').evaluateAll((els) => els.map((e) => (e as HTMLTextAreaElement).value));
}

test('backup: a locked backup hides its contents and restores everything with its passphrase', async ({ page }) => {
  test.setTimeout(300_000);
  await enterHome(page);

  // Something to keep.
  await openObject(page, 'computer');
  await page.getByTestId('ws-note-add').click();
  const note = `Lantern by the door ${Date.now()}`;
  await page.getByTestId('ws-note').first().fill(note);
  await page.getByTestId('ws-close').click();
  await expect(page.getByTestId('workspace')).toBeHidden();

  // Export it locked.
  await page.getByTestId('dock-settings').click();
  await expect(page.getByTestId('storage-counts')).toContainText('1 note or link');
  await page.getByTestId('backup-lock').click();
  await page.getByTestId('backup-passphrase').fill(PASSPHRASE);
  await page.getByTestId('backup-passphrase-again').fill('not the same');
  await expect(page.getByTestId('export-backup')).toBeDisabled();
  await page.getByTestId('backup-passphrase-again').fill(PASSPHRASE);
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('export-backup').click()]);
  expect(download.suggestedFilename()).toMatch(/^sanctum-backup-\d{4}-\d{2}-\d{2}\.locked\.json$/);
  const file = (await download.path())!;
  const raw = await readFile(file, 'utf8');
  const locked = JSON.parse(raw);
  expect(locked.kind).toBe('sanctum-locked-backup');
  expect(locked.cipher.name).toBe('AES-GCM');
  expect(raw).not.toContain('Lantern');

  // Take the note away.
  await page.getByTestId('dock-settings').click();
  await openObject(page, 'computer');
  await page.getByRole('button', { name: 'Delete note' }).first().click();
  await expect.poll(() => noteValues(page)).not.toContain(note);
  await page.getByTestId('ws-close').click();

  // Restore: a wrong passphrase is refused, the right one shows what will come back.
  await page.getByTestId('dock-settings').click();
  await page.getByTestId('import-file').setInputFiles(file);
  await page.getByTestId('restore-passphrase').fill('wrong passphrase here');
  await page.getByTestId('restore-unlock').click();
  await expect(page.getByRole('alert')).toHaveText('That passphrase does not open this backup.');
  await page.getByTestId('restore-passphrase').fill(PASSPHRASE);
  await page.getByTestId('restore-unlock').click();
  await expect(page.getByTestId('restore-summary')).toContainText('1 note or link');

  // A safety copy of the current state is saved first, then it reloads.
  const safety = page.waitForEvent('download');
  await page.getByTestId('restore-confirm').click();
  expect((await safety).suggestedFilename()).toMatch(/^sanctum-backup-.*\.json$/);
  await page.waitForEvent('load', { timeout: 30_000 });
  await enterHome(page);
  await openObject(page, 'computer');
  await expect.poll(() => noteValues(page)).toContain(note);
});

test('backup: one feature exports on its own', async ({ page }) => {
  test.setTimeout(180_000);
  await enterHome(page);
  await openObject(page, 'computer');
  await page.getByTestId('ws-link-title').fill('Trail map');
  await page.getByTestId('ws-link-url').fill('https://example.com/trail');
  await page.getByTestId('ws-link-add').click();
  await page.getByTestId('ws-close').click();
  await page.getByTestId('dock-settings').click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('feature-export-notes').click()]);
  expect(download.suggestedFilename()).toMatch(/^desk-notes-.*\.md$/);
  expect(await readFile((await download.path())!, 'utf8')).toContain('- [Trail map](https://example.com/trail)');
});
