import { test, expect } from '@playwright/test';

test('unavailable charger links give a generic recovery screen', async ({ page }) => {
  await page.goto('/chargers/aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa');
  await expect(
    page.getByRole('heading', { name: 'Charging space unavailable.', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('main').getByText(/suspended|moderation reason/i)).toHaveCount(0);
  expect(
    await page
      .locator('meta[name="robots"]')
      .evaluateAll((tags) => tags.some((tag) => tag.getAttribute('content')?.includes('noindex'))),
  ).toBe(true);
  await page.getByRole('main').getByRole('link', { name: 'Explore charging spaces' }).click();
  await expect(page).toHaveURL(/\/explore$/);
  await expect(page.getByLabel('YOUR CITY')).toBeVisible();
});
