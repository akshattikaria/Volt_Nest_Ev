import { test, expect } from '@playwright/test';

test('a bookmarked discovery filter survives reload and remains shareable', async ({ page }) => {
  await page.goto('/explore?city=Bengaluru&vehicle=car&view=list&q=Canopy');
  await expect(page.getByLabel('YOUR CITY')).toHaveValue('Bengaluru');
  await expect(page.getByLabel('Search chargers or neighbourhoods')).toHaveValue('Canopy');
  await expect(page.getByRole('link', { name: 'View Canopy Workspaces' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'View The Green Courtyard' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel('YOUR CITY')).toHaveValue('Bengaluru');
  await expect(page.getByLabel('Results view')).toHaveValue('list');
  await page.getByLabel('Search chargers or neighbourhoods').fill('');
  await expect.poll(() => new URL(page.url()).searchParams.get('q')).toBe(null);
});

test('original guides and commission-free explanations work without advertising', async ({
  page,
}) => {
  const adRequests: string[] = [];
  page.on('request', (request) => {
    if (/googlesyndication|doubleclick|googleadservices/.test(request.url()))
      adRequests.push(request.url());
  });
  await page.goto('/guides');
  await page.getByRole('link', { name: /Start with the connector, not just the power/ }).click();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Start with the connector, not just the power.' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Avoid improvised connections' })).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator('meta[name="robots"]')
        .evaluateAll(
          (tags) =>
            tags.length > 0 &&
            tags.every((tag) => tag.getAttribute('content')?.includes('noindex')),
        ),
    )
    .toBe(true);
  await page.goto('/how-it-works');
  await expect(
    page.getByRole('heading', { name: 'No booking commission. Clearer connections.' }),
  ).toBeVisible();
  await expect(page.getByText(/₹0 platform commission/)).toBeVisible();
  expect(adRequests).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
