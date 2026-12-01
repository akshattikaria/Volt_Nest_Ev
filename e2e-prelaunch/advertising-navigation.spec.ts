import { test, expect } from '@playwright/test';

test('waitlist navigation discards document-scoped provider code after public client navigation', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  // Stub the persistent global an already-executed provider creates. This checks
  // the document boundary without enabling ads or contacting a live network.
  await page.evaluate(() => {
    Object.assign(window, { voltnestAuditProvider: { active: true } });
  });
  await page.locator('footer a[href="/guides"]').click();
  await expect(page).toHaveURL(/\/guides$/);
  expect(await page.evaluate(() => Reflect.has(window, 'voltnestAuditProvider'))).toBe(true);
  const freshDocument = page.waitForRequest(
    (request) => request.isNavigationRequest() && new URL(request.url()).pathname === '/waitlist',
  );
  await page.locator('footer a[href="/waitlist"]').click();
  await freshDocument;
  await expect(page).toHaveURL(/\/waitlist$/);
  await expect(
    page.getByRole('heading', { name: 'Interest form unavailable in this preview.' }),
  ).toBeVisible();
  expect(await page.evaluate(() => Reflect.has(window, 'voltnestAuditProvider'))).toBe(false);
});
