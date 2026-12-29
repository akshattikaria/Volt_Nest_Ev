import { test, expect } from '@playwright/test';
test('prelaunch content works without fictional chargers or advertising requests', async ({
  page,
}) => {
  const ads: string[] = [],
    errors: string[] = [];
  page.on('request', (r) => {
    if (/googlesyndication|doubleclick|fundingchoices/.test(r.url())) ads.push(r.url());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  expect((await page.goto('/'))?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('link', { name: /The Green Courtyard/ })).toHaveCount(0);
  await page.goto('/explore?city=Pune&connector=CCS2&view=map');
  await expect(page.getByLabel('YOUR CITY')).toHaveValue('Pune');
  await expect(page.getByLabel('Results view')).toHaveValue('map');
  await expect(page.getByRole('region', { name: /Map showing/ })).toBeVisible();
  await page.goto('/guides');
  await page.locator('main a[href^="/guides/"]').first().click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.goto('/how-it-works');
  await expect(page.getByText(/12%|₹176/)).toHaveCount(0);
  await expect(page.getByText(/directly to/i).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(ads).toEqual([]);
  expect(errors).toEqual([]);
});
test('preview closes account, lead and payment writes without fake success', async ({
  page,
  request,
  baseURL,
}) => {
  await page.goto('/login');
  await expect(
    page.getByText('Accounts are disabled in this preview.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /Continue as/ })).toHaveCount(0);
  await page.goto('/waitlist');
  await expect(
    page.getByRole('heading', { name: 'Interest form unavailable in this preview.' }),
  ).toBeVisible();
  await expect(page.getByLabel('Email', { exact: true })).toHaveCount(0);
  for (const path of ['auth', 'demo', 'action']) {
    const r = await request.post(`/api/${path}`, {
      headers: { Origin: baseURL! },
      data: path === 'action' ? { action: 'hold', input: {} } : { role: 'admin' },
    });
    expect(r.status()).toBe(503);
  }
  expect(
    (
      await request.post('/api/action', {
        headers: { Origin: 'https://untrusted.invalid' },
        data: { action: 'waitlist', input: {} },
      })
    ).status(),
  ).toBe(403);
  expect(await (await request.get('/api/snapshot')).json()).toMatchObject({
    mode: 'preview',
    listings: [],
    bookings: [],
    user: null,
  });
  const ready = await request.get('/api/health/ready');
  expect(ready.status()).toBe(200);
  expect(await ready.json()).toMatchObject({ mode: 'preview', reservationsEnabled: false });
  expect((await request.get('/ads.txt')).status()).toBe(404);
  expect(await (await request.get('/robots.txt')).text()).toContain('Disallow: /');
});
test('navigation and privacy controls remain usable on mobile', async ({
  page,
  isMobile,
  request,
  baseURL,
}) => {
  await page.goto('/');
  if (isMobile) {
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await page
      .getByRole('navigation', { name: 'Mobile menu' })
      .getByRole('link', { name: 'Interest form demo' })
      .click();
    await expect(page).toHaveURL(/\/waitlist$/);
  }
  await page.goto('/account');
  await expect(
    page.getByRole('heading', { name: 'Account settings require a Supabase account.' }),
  ).toBeVisible();
  for (const path of ['/host', '/admin']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('button', { name: /Continue as administrator/ })).toHaveCount(0);
  }
  expect(
    (
      await request.post('/api/ad-consent', {
        headers: { Origin: 'https://untrusted.invalid' },
        data: { consent: true },
      })
    ).status(),
  ).toBe(403);
  const consent = await request.post('/api/ad-consent', {
    headers: { Origin: baseURL! },
    data: { consent: false },
  });
  expect(consent.status()).toBe(200);
  expect(consent.headers()['set-cookie']).toContain('HttpOnly');
});
