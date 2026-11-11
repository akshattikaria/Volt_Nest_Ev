import { test, expect } from '@playwright/test';

test('a failed confirmed action shows its error in the dialog and can be retried', async ({
  page,
}) => {
  await page.goto('/login?next=/chargers/nest-bandra');
  await page.getByRole('button', { name: 'Continue as driver' }).click();
  await page
    .getByLabel('Charging date')
    .fill(
      new Date(Date.now() + 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
    );
  await page.getByRole('button', { name: '06:00 – 08:00' }).click();
  await page.getByRole('button', { name: 'Reserve this slot' }).click();
  await expect(page).toHaveURL(/\/bookings\/[\w-]+\/checkout$/);
  await page.goto(new URL(page.url()).pathname.replace('/checkout', ''));

  let attempts = 0;
  await page.route('**/api/action', async (route) => {
    if (route.request().postDataJSON()?.action !== 'cancel') return route.continue();
    attempts++;
    if (attempts === 1)
      return route.fulfill({
        status: 503,
        json: { error: 'Cancellation could not be completed. Please retry.' },
      });
    return route.continue();
  });

  const cancel = page.getByRole('button', { name: 'Cancel reservation' });
  const dialog = page.getByRole('alertdialog');
  await cancel.click();
  await expect(dialog).toHaveAccessibleDescription(/Cancel this booking/);
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText(
    'Cancellation could not be completed. Please retry.',
  );
  await expect(dialog.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'Cancellation could not' })).toHaveCount(
    1,
  );
  await expect(dialog.getByRole('button', { name: 'Confirm', exact: true })).toBeEnabled();

  await dialog.getByRole('button', { name: 'Go back' }).click();
  await expect(dialog).toBeHidden();
  await expect(cancel).toBeFocused();
  await cancel.click();
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Booking cancelled' })).toBeVisible();
  expect(attempts).toBe(2);
});
