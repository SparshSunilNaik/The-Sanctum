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
