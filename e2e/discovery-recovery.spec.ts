import { test, expect } from '@playwright/test';
import { demoListings } from '../src/lib/fixtures';

test('stale shared and history page URLs recover visible charging spaces', async ({ page }) => {
  await page.goto('/explore?view=list&page=999');
  await expect(
    page.getByRole('link', { name: 'View The Green Courtyard', exact: true }),
  ).toBeVisible();
  await expect.poll(() => new URL(page.url()).searchParams.get('page')).toBeNull();
  await expect(page.locator('#results article')).toHaveCount(3);

  // A browser back action can restore another stale page with identical filters.
  await page.evaluate(() => {
    history.pushState(null, '', '/explore?view=list&page=10000');
    history.pushState(null, '', '/explore?view=list&page=9999');
  });
  await page.goBack();
  await expect.poll(() => new URL(page.url()).searchParams.get('page')).toBeNull();
  await expect(page.locator('#results article')).toHaveCount(3);
});

test('changing filters resets a valid later page and exposes selected filter state', async ({
  page,
  baseURL,
}) => {
  // Populate only this signed, isolated development workspace. These are never
  // real listings and require the private administrator persona to approve.
  await page.goto('/login');
  await page.getByRole('button', { name: 'Continue as administrator' }).click();
  await expect(page).not.toHaveURL(/\/login/);
  for (let index = 0; index < 10; index++) {
    const created = await page.request.post('/api/action', {
      headers: { Origin: baseURL! },
      data: {
        action: 'create_listing',
        input: {
          ...demoListings[0],
          name: `Fictional pagination space ${index}`,
          authorized: true,
        },
      },
    });
    expect(created.ok()).toBe(true);
    const { data: listing } = await created.json();
    const approved = await page.request.post('/api/action', {
      headers: { Origin: baseURL! },
      data: { action: 'moderate', input: { id: listing.id, status: 'approved' } },
    });
    expect(approved.ok()).toBe(true);
  }

  await page.goto('/explore?view=list&page=2');
  await expect(page.getByText('Page 2 of 2', { exact: true })).toBeVisible();
  await expect(page.locator('#results article')).toHaveCount(1);
  await page.getByRole('button', { name: 'Two-wheelers', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Two-wheelers', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('button', { name: 'All chargers', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  await expect(
    page.getByRole('link', { name: 'View Little Leaf Garage', exact: true }),
  ).toBeVisible();
  await expect(page.locator('#results article')).toHaveCount(1);
  await expect.poll(() => new URL(page.url()).searchParams.get('page')).toBeNull();

  await page.getByLabel('Search chargers or neighbourhoods').fill('no-matching-fictional-space');
  await expect(page.getByRole('heading', { name: 'No spaces match just yet.' })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await expect(page.getByRole('button', { name: 'All chargers', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByText('Page 1 of 2', { exact: true })).toBeVisible();
  await expect(page.locator('#results article')).toHaveCount(12);
});
