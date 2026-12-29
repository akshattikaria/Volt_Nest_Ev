import { test, expect, Page } from '@playwright/test';
async function role(page: Page, name: 'driver' | 'host' | 'administrator', next = '/dashboard') {
  await page.goto(`/login?next=${next}`);
  await page.getByRole('button', { name: `Continue as ${name}` }).click();
  await expect(page).not.toHaveURL(/\/login/);
}
async function tomorrow(page: Page) {
  await page
    .getByLabel('Charging date')
    .fill(
      new Date(Date.now() + 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
    );
}
async function pay(page: Page, kind: 'deposit' | 'balance' = 'deposit') {
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: /Simulate paying/ }).click();
  await expect(page).toHaveURL(/\/bookings\/[\w-]+\?confirmed=1$/);
  await expect(page.getByText('deposit_paid', { exact: false })).toHaveCount(0);
  if (kind === 'deposit')
    await expect(page.getByRole('heading', { name: 'Your spot is saved.' })).toBeVisible();
}
test('discovery, filters, accessible map and mobile navigation', async ({ page, isMobile }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Your next charge/ })).toBeVisible();
  await page.getByLabel('YOUR CITY').selectOption('Bengaluru');
  await expect(page.getByRole('link', { name: /Canopy Workspaces/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /The Green Courtyard/ })).toHaveCount(0);
  await page.getByLabel('YOUR CITY').selectOption('Mumbai');
  await page.getByRole('button', { name: 'Two-wheelers', exact: true }).click();
  await expect(page.getByRole('link', { name: /Little Leaf Garage/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /The Green Courtyard/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'All chargers', exact: true }).click();
  await page.getByRole('button', { name: 'Filters', exact: true }).click();
  await page.getByRole('combobox', { name: 'Connector', exact: true }).selectOption('CCS2');
  await expect(page.getByRole('link', { name: /Lakeside Charge Hub/ })).toBeVisible();
  await page.getByLabel('Results view').selectOption('map');
  await expect(page.getByRole('region', { name: /Map showing/ })).toBeVisible();
  if (isMobile) {
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await page
      .getByRole('navigation', { name: 'Mobile menu' })
      .getByRole('link', { name: 'Interest form demo' })
      .click();
    await expect(page).toHaveURL('/waitlist');
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
test('complete deposit, balance, host check-in and session receipt', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await role(page, 'driver', '/chargers/nest-bandra');
  await tomorrow(page);
  await page.getByRole('button', { name: '06:00 – 08:00' }).click();
  await page.getByRole('button', { name: 'Reserve this slot' }).click();
  await expect(page.getByRole('heading', { name: 'Save your spot.' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Simulate paying ₹60' })).toBeVisible();
  await pay(page);
  const url = new URL(page.url()),
    bookingPath = url.pathname;
  const code = await page.locator('p.font-mono.text-3xl').innerText();
  await page.getByRole('link', { name: 'Pay remaining ₹140' }).click();
  await expect(page.getByRole('button', { name: 'Simulate paying ₹140' })).toBeVisible();
  await pay(page, 'balance');
  await role(page, 'host', bookingPath);
  await page.getByLabel('Driver’s six-digit booking code').fill(code.trim());
  await page.getByRole('button', { name: 'Verify code & simulate arrival' }).click();
  await page.getByRole('button', { name: 'Start charging session' }).click();
  await page.getByRole('button', { name: 'Complete charging session' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Good energy, all done.' })).toBeVisible();
  await expect(
    page
      .getByText('host earning', { exact: true })
      .locator('..')
      .getByText('₹200', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('commission', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Host session controls', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Charging session completed', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Transaction receipt' }).click();
  await expect(page.getByText('Simulated transaction receipt', { exact: true })).toBeVisible();
  await role(page, 'driver', bookingPath);
  await expect(page.getByRole('heading', { name: 'Good energy, all done.' })).toBeVisible();
  expect(errors).toEqual([]);
});
test('failed deposit, retry, cancellation and refund', async ({ page }) => {
  await role(page, 'driver', '/chargers/nest-bandra');
  await tomorrow(page);
  await page.getByRole('button', { name: '08:00 – 10:00' }).click();
  await page.getByRole('button', { name: 'Reserve this slot' }).click();
  await page.getByLabel('Simulated gateway outcome').selectOption('failed');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Simulate paying ₹60' }).click();
  await expect(page.getByRole('status')).toContainText('recorded');
  await page.getByRole('button', { name: 'Replay duplicate callback' }).click();
  await expect(page.getByRole('status')).toContainText('Duplicate');
  await page.getByLabel('Simulated gateway outcome').selectOption('success');
  await page.getByRole('button', { name: 'Simulate paying ₹60' }).click();
  await page.getByRole('button', { name: 'Cancel reservation' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Booking cancelled' })).toBeVisible();
  await expect(page.getByText('Refunded: ₹60', { exact: true })).toBeVisible();
});
test('interest form, admin restriction and listing moderation', async ({ page }) => {
  await page.goto('/waitlist');
  await page.getByLabel('Email', { exact: true }).fill(`demo-${Date.now()}@example.com`);
  await page.getByLabel('Your city', { exact: true }).fill('Pune');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Submit test entry', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Test entry recorded.' })).toBeVisible();
  await role(page, 'driver', '/admin');
  await expect(page.getByRole('heading', { name: 'Administrator access required.' })).toBeVisible();
  await role(page, 'administrator', '/admin');
  await expect(page.getByRole('heading', { name: /Interest form · 1 test entries/ })).toBeVisible();
  const row = page
    .locator('div.rounded-xl.border')
    .filter({ has: page.getByRole('link', { name: 'A new neighbourhood nest', exact: true }) });
  await row.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(row.getByText('approved', { exact: true })).toBeVisible();
});
test('host creates and edits a listing without self-approval', async ({ page }) => {
  await role(page, 'host', '/host/listings/new');
  await page.getByLabel('Space name', { exact: true }).fill('A student test charging space');
  await page.getByLabel('Neighbourhood', { exact: true }).fill('Demo Neighbourhood');
  await page
    .getByLabel('About your space', { exact: true })
    .fill('Fictional test facility for a supervised portfolio demonstration.');
  await page
    .getByLabel('Public access conditions', { exact: true })
    .fill('Ask the demo host for entry guidance.');
  await page.getByRole('checkbox', { name: /I own or am authorized/ }).check();
  await page.getByRole('button', { name: 'Submit for admin approval' }).click();
  await expect(page).toHaveURL('/host');
  const row = page.locator('div.flex.flex-wrap.items-center.justify-between').filter({
    has: page.getByRole('link', { name: 'A student test charging space', exact: true }),
  });
  await expect(row.getByText('pending · Available')).toBeVisible();
  await row.getByRole('link', { name: 'Edit listing' }).click();
  await page.getByLabel('Space name', { exact: true }).fill('Updated student charging space');
  await page.getByRole('checkbox', { name: /I own or am authorized/ }).check();
  await page.getByRole('button', { name: 'Submit for admin approval' }).click();
  await expect(
    page.getByRole('link', { name: 'Updated student charging space', exact: true }),
  ).toBeVisible();
});

test('manual booking requests can be rejected by the host with a full refund', async ({ page }) => {
  await role(page, 'driver', '/chargers/nest-pune');
  await tomorrow(page);
  await page.getByRole('button', { name: '06:00 – 08:00' }).click();
  await page.getByRole('button', { name: 'Reserve this slot' }).click();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Simulate paying ₹72' }).click();
  await expect(page.getByRole('heading', { name: 'Waiting on your host.' })).toBeVisible();
  const booking = new URL(page.url()).pathname;
  await role(page, 'host', booking);
  await page.getByRole('button', { name: 'Reject & refund' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Booking rejected' })).toBeVisible();
  await expect(page.getByText('Refunded: ₹72', { exact: true })).toBeVisible();
});

test('API rejects cross-origin mutations and isolates browser workspaces', async ({
  page,
  browser,
}) => {
  const denied = await page.request.post('/api/demo', {
    headers: { Origin: 'https://unrelated.invalid' },
    data: { role: 'admin' },
  });
  expect(denied.status()).toBe(403);
  await role(page, 'driver', '/chargers/nest-bandra');
  await tomorrow(page);
  await page.getByRole('button', { name: '10:00 – 12:00' }).click();
  await page.getByRole('button', { name: 'Reserve this slot' }).click();
  await expect(page).toHaveURL(/\/bookings\/[\w-]+\/checkout$/);
  const booking = new URL(page.url()).pathname.replace('/checkout', '');
  const other = await browser.newContext();
  const response = await other.request.get('/api/snapshot');
  expect((await response.json()).bookings).toEqual([]);
  const privatePage = await other.newPage();
  await privatePage.goto(`http://127.0.0.1:3000${booking}`);
  await expect(privatePage).toHaveURL(/\/login/);
  await other.close();
});
