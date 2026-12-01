// Verifies an existing demo deployment. Does not deploy anything or use real payments.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium } from '@playwright/test';

const supplied = process.argv[2] || process.env.PUBLIC_DEMO_URL;
if (!supplied) throw new Error('Usage: npm run test:public -- https://YOUR-VERIFIED-DEMO-URL');
const target = new URL(supplied);
if (target.username || target.password)
  throw new Error('Do not put credentials in the preview URL');
const origin = target.origin;
if (target.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(target.hostname)) {
  throw new Error('External public previews must use HTTPS');
}
const browser = await chromium.launch({
  executablePath:
    process.env.PLAYWRIGHT_CHROMIUM_PATH ||
    (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  args: ['--no-sandbox'],
});
try {
  const proxy = process.env.HTTPS_PROXY || process.env.HTTP_PROXY;
  const loopback = ['localhost', '127.0.0.1'].includes(target.hostname);
  const context = await browser.newContext(proxy && !loopback ? { proxy: { server: proxy } } : {});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const anonymous = await context.request.get(`${origin}/api/snapshot`);
  assert.equal(anonymous.status(), 200);
  assert.equal(
    (await anonymous.json()).mode,
    'demo',
    'This verifier must only run against demonstration data',
  );
  const login = await page.goto(`${origin}/login`);
  assert.equal(login.status(), 200);
  assert.equal(await page.getByRole('button', { name: /Continue as administrator/ }).count(), 0);
  const denied = await context.request.post(`${origin}/api/demo`, {
    headers: { Origin: origin },
    data: { role: 'admin' },
  });
  assert.equal(denied.status(), 403, 'Direct administrator login must be denied');
  const moderate = await context.request.post(`${origin}/api/action`, {
    headers: { Origin: origin },
    data: { action: 'moderate', input: { id: 'nest-review', status: 'approved' } },
  });
  assert.equal(moderate.status(), 403, 'Direct moderation must be denied');
  const admin = await page.goto(`${origin}/admin`);
  assert.equal(admin.status(), 404, 'Public demo admin page must not be served');
  console.log('Public administration restrictions: verified');

  await page.goto(`${origin}/login?next=/chargers/nest-bandra`);
  await page.getByRole('button', { name: /Continue as driver/ }).click();
  await page.waitForURL('**/chargers/nest-bandra');
  await page
    .getByLabel('Charging date')
    .fill(
      new Date(Date.now() + 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
    );
  await page.getByRole('button', { name: '06:00 – 08:00' }).click();
  await page.getByRole('button', { name: 'Reserve this slot' }).click();
  await page.waitForURL('**/checkout');
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Simulate paying ₹60' }).click();
  await page.waitForURL('**?confirmed=1');
  const bookingPath = new URL(page.url()).pathname;
  const code = (await page.locator('p.font-mono.text-3xl').innerText()).trim();
  await page.getByRole('link', { name: 'Pay remaining ₹140' }).click();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Simulate paying ₹140' }).click();
  await page.waitForURL('**?confirmed=1');
  await page.goto(`${origin}/login?next=${bookingPath}`);
  await page.getByRole('button', { name: /Continue as host/ }).click();
  await page.waitForURL(`**${bookingPath}`);
  await page.getByLabel('Driver’s six-digit booking code').fill(code);
  await page.getByRole('button', { name: 'Verify code & simulate arrival' }).click();
  await page.getByRole('button', { name: 'Start charging session' }).click();
  await page.getByRole('button', { name: 'Complete charging session' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.getByRole('heading', { name: 'Good energy, all done.' }).waitFor();
  assert.equal(
    await page
      .getByText('host earning', { exact: true })
      .locator('..')
      .getByText('₹200', { exact: true })
      .isVisible(),
    true,
  );
  assert.equal(await page.getByText('commission', { exact: true }).count(), 0);
  await page.getByRole('link', { name: 'Transaction receipt' }).click();
  await page.getByText('Simulated transaction receipt', { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log('Driver login, deposit, balance, host check-in, completion and receipt: verified');
  console.log('Verified origin:', origin);
} finally {
  await browser.close();
}
