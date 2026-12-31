import { expect, test } from '@playwright/test';

test('the production app and a saved project reopen offline', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create project' }).click();
  await expect(page.locator('.save-state')).toHaveClass(/saved/, { timeout: 10_000 });

  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(page.locator('.project-name')).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('.project-name')).toBeVisible();
  await expect(page.locator('.save-state')).toContainText('Saved on this device');
});
