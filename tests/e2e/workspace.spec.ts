import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { enterHome, openObject } from './helpers';

async function openWorkspace(page: Page) {
  await openObject(page, 'computer');
  await expect(page.getByTestId('workspace')).toBeVisible({ timeout: 30_000 });
}

test('workspace: a project with tasks on the board, milestones and a repository', async ({ page }) => {
  test.setTimeout(240_000);
  const errors: string[] = [];
  await enterHome(page, errors);
  await openWorkspace(page);

  await page.getByTestId('ws-tab-projects').click();
  await page.getByTestId('ws-project-new').click();
  const name = `Mount ${Date.now()}`;
  await page.getByTestId('ws-project-name').fill(name);
  for (const t of ['Order bearings', 'Cut the base plate', 'Balance the tube']) {
    await page.getByTestId('ws-task-input').fill(t);
    await page.getByTestId('ws-task-input').press('Enter');
  }
  await expect(page.getByTestId('ws-column-todo').getByTestId('ws-task')).toHaveCount(3);

  // Drag a card to Done.
  const card = page.getByTestId('ws-task').filter({ hasText: 'Order bearings' });
  const from = (await card.boundingBox())!;
  const to = (await page.getByTestId('ws-column-done').boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + 80, { steps: 12 });
  await page.mouse.up();
  await expect(page.getByTestId('ws-column-done').getByTestId('ws-task')).toHaveText(/Order bearings/);

  // Or move one along with its arrow.
  await page.getByTestId('ws-task').filter({ hasText: 'Cut the base plate' }).getByTestId('ws-task-right').click();
  await expect(page.getByTestId('ws-column-doing').getByTestId('ws-task')).toHaveText(/Cut the base plate/);

  // The list view shows the same tasks.
  await page.getByTestId('ws-view-list').click();
  await expect(page.getByTestId('ws-task-check')).toHaveCount(3);
  await page.getByTestId('ws-view-board').click();

  await page.getByTestId('ws-project-repo').fill('owner/telescope');
  await expect(page.getByTestId('ws-project-repo-link')).toHaveAttribute('href', 'https://github.com/owner/telescope');
  await page.getByTestId('ws-milestone-input').fill('First light');
  await page.getByTestId('ws-milestone-input').press('Enter');
  await page.getByTestId('ws-project-notes').fill('Check the counterweight.');

  // Close, reload, and it is all there.
  await page.getByTestId('ws-close').click();
  await expect(page.getByTestId('workspace')).toBeHidden();
  await page.reload();
  await enterHome(page);
  await openWorkspace(page);
  await page.getByTestId('ws-tab-projects').click();
  await page.getByTestId('ws-project-search').fill('balance the tube');
  await expect(page.getByTestId('ws-project-card').filter({ hasText: name })).toHaveCount(1);
  await page.getByTestId('ws-project-card').filter({ hasText: name }).click();
  await expect(page.getByTestId('ws-column-done').getByTestId('ws-task')).toHaveText(/Order bearings/);
  await expect(page.getByTestId('ws-project-notes')).toHaveValue('Check the counterweight.');

  // Archive, find it in the archive, then delete it with a confirmation.
  await page.getByTestId('ws-project-archive').click();
  await page.getByTestId('ws-project-back').click();
  await expect(page.getByTestId('ws-project-card').filter({ hasText: name })).toHaveCount(0);
  await page.getByTestId('ws-project-archived').click();
  await page.getByTestId('ws-project-card').filter({ hasText: name }).click();
  await page.getByTestId('ws-project-delete').click();
  await page.getByTestId('ws-project-confirm-delete').click();
  await expect(page.getByTestId('ws-project-card').filter({ hasText: name })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('workspace: applications import and export as CSV, and show up as coming up', async ({ page }) => {
  test.setTimeout(240_000);
  await enterHome(page);
  await openWorkspace(page);
  await page.getByTestId('ws-tab-jobs').click();

  const tag = Date.now();
  const soon = new Date(Date.now() + 2 * 86_400_000);
  const followUp = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, '0')}-${String(soon.getDate()).padStart(2, '0')}`;
  const csv = ['Employer,Position,Stage,Date applied,Follow-up,Notes', `Test Co ${tag},Engineer,Applied,2026-03-02,${followUp},"Said ""hi"", twice"`, ',,,,,'].join('\n');
  await page.getByTestId('ws-job-file').setInputFiles({ name: 'jobs.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  const row = page.getByTestId('ws-job-row').filter({ hasText: `Test Co ${tag}` });
  await expect(row).toHaveCount(1);

  // Importing the same file again adds nothing.
  await page.getByTestId('ws-job-file').setInputFiles({ name: 'jobs.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await expect(row).toHaveCount(1);

  // Edit it: an interview, a note.
  await row.click();
  await expect(page.getByTestId('ws-job-notes')).toHaveValue('Said "hi", twice');
  await page.getByTestId('ws-interview-add').click();
  await expect(page.getByTestId('ws-job-status')).toHaveValue('interviewing');
  await page.getByTestId('ws-interview-note').fill('Panel');
  await page.getByTestId('ws-job-back').click();

  // Filters and search.
  await page.getByTestId('ws-job-status-interviewing').click();
  await expect(row).toHaveCount(1);
  await page.getByTestId('ws-job-status-offer').click();
  await expect(row).toHaveCount(0);
  await page.getByTestId('ws-job-status-open').click();
  await page.getByTestId('ws-job-search').fill(`test co ${tag}`);
  await expect(page.getByTestId('ws-job-row')).toHaveCount(1);

  // Export carries it out again.
  const download = page.waitForEvent('download');
  await page.getByTestId('ws-job-export').click();
  const file = await (await download).path();
  const text = await readFile(file, 'utf8');
  expect(text).toContain(`Test Co ${tag}`);
  expect(text).toContain('"Said ""hi"", twice"');

  // The follow-up is on the desk.
  await page.getByTestId('ws-tab-desk').click();
  await expect(page.getByTestId('ws-upcoming-item').filter({ hasText: `Test Co ${tag}` })).toHaveCount(1);
  await page.getByTestId('ws-upcoming-item').filter({ hasText: `Test Co ${tag}` }).click();
  await expect(page.getByTestId('ws-job-company')).toHaveValue(`Test Co ${tag}`);

  // Delete with a confirmation.
  await page.getByTestId('ws-job-delete').click();
  await page.getByTestId('ws-job-confirm-delete').click();
  await expect(page.getByTestId('ws-job-row').filter({ hasText: `Test Co ${tag}` })).toHaveCount(0);
});

test('workspace: notes, links and the focus timer', async ({ page }) => {
  test.setTimeout(180_000);
  await enterHome(page);
  await openWorkspace(page);

  await page.getByTestId('ws-note-add').click();
  const note = `Remember the tripod ${Date.now()}`;
  await page.getByTestId('ws-note').first().fill(note);
  await page.getByTestId('ws-link-title').fill('Star chart');
  await page.getByTestId('ws-link-url').fill('example.com/stars');
  await page.getByTestId('ws-link-add').click();
  await expect(page.getByTestId('ws-link').filter({ hasText: 'Star chart' }).first()).toHaveAttribute('href', 'https://example.com/stars');

  await page.getByTestId('ws-focus-15').click();
  await page.getByTestId('ws-focus-start').click();
  await expect(page.getByTestId('ws-focus-left')).toHaveText(/^1[45]:\d\d$/);
  await page.getByTestId('ws-focus-pause').click();
  await expect(page.getByTestId('ws-focus-resume')).toBeVisible();

  await page.getByTestId('ws-close').click();
  await page.reload();
  await enterHome(page);
  await openWorkspace(page);
  const values = await page.getByTestId('ws-note').evaluateAll((els) => els.map((e) => (e as HTMLTextAreaElement).value));
  expect(values).toContain(note);
  // The paused timer is still paused after the reload.
  await expect(page.getByTestId('ws-focus-resume')).toBeVisible();
  await page.getByTestId('ws-focus-stop').click();
  await expect(page.getByTestId('ws-focus-start')).toBeVisible();
});
