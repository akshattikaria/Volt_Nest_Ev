import { test, expect } from '@playwright/test';
test('a role chosen before the page finishes loading is not lost', async ({ page }) => {
  // Slow scripts widen the gap between seeing a button and the button responding.
  await page.route('**/_next/static/**/*.js*', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.goto('/login?next=/chargers/nest-bandra', { waitUntil: 'commit' });
  const driver = page.getByRole('button', { name: 'Continue as driver' });
  await driver.waitFor();
  await expect(driver).toBeDisabled();
  await driver.click();
  await expect(page).toHaveURL(/\/chargers\/nest-bandra$/);
  await expect(page.getByLabel('Charging date')).toBeVisible();
});
