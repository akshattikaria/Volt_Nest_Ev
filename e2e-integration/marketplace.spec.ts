import { test, expect, type BrowserContext, type Browser } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { randomUUID, createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
const origin = 'http://127.0.0.1:3003',
  api = 'http://127.0.0.1:54331',
  mail = process.env.VOLTNEST_INTEGRATION_MAIL_URL!;
const password = `Local-${randomUUID()}-42!`;
let host: BrowserContext, driver: BrowserContext, admin: BrowserContext;
let hostEmail: string, driverEmail: string;
const anonymous = createClient(api, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});
async function action(context: BrowserContext, name: string, input: object) {
  const response = await context.request.post(origin + '/api/action', {
    headers: { Origin: origin },
    data: { action: name, input },
  });
  expect(response.status(), `Action ${name} failed`).toBe(200);
  return (await response.json()).data;
}
async function mailLink(context: BrowserContext, email: string, type: 'signup' | 'recovery') {
  let found = '';
  await expect
    .poll(
      async () => {
        const list = await (await context.request.get(mail + '/api/v1/messages?limit=100')).json();
        for (const item of list.messages || []) {
          if (!(item.To || []).some((to: { Address: string }) => to.Address === email)) continue;
          const message = await (
            await context.request.get(`${mail}/api/v1/message/${item.ID}`)
          ).json();
          const urls =
            String(message.HTML || message.Text || '')
              .replaceAll('&amp;', '&')
              .match(/https?:\/\/[^\s"<>]+/g) || [];
          const url = urls.find(
            (value) =>
              value.includes('/verify?') && new URL(value).searchParams.get('type') === type,
          );
          if (url) {
            expect(new URL(url).origin).toBe(api);
            found = url;
            return true;
          }
        }
        return false;
      },
      { timeout: 30000, intervals: [500, 1000] },
    )
    .toBe(true);
  return found;
}
async function register(browser: Browser, name: string) {
  const email = `voltnest-it-${randomUUID()}@example.invalid`,
    context = await browser.newContext(),
    page = await context.newPage();
  await page.goto(origin + '/register');
  await page.getByLabel('Your name', { exact: true }).fill(name);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await expect(
    page.getByText('Check your email to confirm your account.', { exact: true }),
  ).toBeVisible();
  await page.goto(await mailLink(context, email, 'signup'));
  await expect(page).toHaveURL(/\/dashboard$/);
  const snapshot = await (await context.request.get(origin + '/api/snapshot')).json();
  expect(snapshot.mode).toBe('supabase');
  expect(snapshot.user.email).toBe(email);
  return { context, page, email, id: snapshot.user.id as string };
}
function localSql(sql: string) {
  if (process.env.VOLTNEST_INTEGRATION_LOCAL !== 'true')
    throw new Error('Local integration fixture guard');
  const env = { ...process.env };
  for (const key of [
    'DOCKER_HOST',
    'DOCKER_CONTEXT',
    'DOCKER_TLS',
    'DOCKER_TLS_VERIFY',
    'DOCKER_CERT_PATH',
  ])
    delete env[key];
  return execFileSync(
    'docker',
    [
      '--host=unix:///var/run/docker.sock',
      'exec',
      '-i',
      'supabase_db_voltnest-it',
      'psql',
      '-X',
      '-q',
      '-U',
      'postgres',
      '-d',
      'postgres',
      '-v',
      'ON_ERROR_STOP=1',
    ],
    { input: sql, env, encoding: 'utf8' },
  );
}
function totp(secret: string) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const character of secret.toUpperCase().replace(/=+$/, ''))
    bits += alphabet.indexOf(character).toString(2).padStart(5, '0');
  const key = Buffer.from((bits.match(/.{8}/g) || []).map((byte) => parseInt(byte, 2))),
    counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac('sha1', key).update(counter).digest(),
    offset = digest[digest.length - 1] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
}
test.describe.serial('real local Supabase account and host workflows', () => {
  test.beforeAll(async ({ browser }) => {
    const h = await register(browser, 'Integration host'),
      d = await register(browser, 'Integration driver'),
      a = await register(browser, 'Integration administrator');
    host = h.context;
    hostEmail = h.email;
    driver = d.context;
    driverEmail = d.email;
    admin = a.context;
    expect(a.id).toMatch(/^[0-9a-f-]{36}$/);
    localSql(`update public.profiles set is_admin=true where id='${a.id}';`);
  });
  test.afterAll(async () => {
    for (const context of [host, driver, admin]) await context?.close();
  });
  test('email confirmation, recovery, sign-in and profile persist across a new browser context', async ({
    browser,
  }) => {
    await action(driver, 'update_profile', {
      name: 'Persistent integration driver',
      city: 'Pune',
      interest: 'driver',
      vehicle: 'car',
    });
    const newContext = await browser.newContext(),
      page = await newContext.newPage();
    await page.goto(origin + '/login');
    await page.getByLabel('Email', { exact: true }).fill(driverEmail);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    expect(
      (await (await newContext.request.get(origin + '/api/snapshot')).json()).prelaunch.profile
        .city,
    ).toBe('Pune');
    await newContext.request.post(origin + '/api/logout', {
      headers: { Origin: origin },
      data: {},
    });
    expect((await (await newContext.request.get(origin + '/api/snapshot')).json()).user).toBeNull();
    await page.goto(origin + '/forgot-password');
    await page.getByLabel('Email', { exact: true }).fill(driverEmail);
    await page.getByRole('button', { name: 'Send recovery link', exact: true }).click();
    await expect(page.getByText(/If that address is eligible/)).toBeVisible();
    await page.goto(await mailLink(newContext, driverEmail, 'recovery'));
    await expect(page).toHaveURL(/\/account\/reset-password$/);
    const changed = password + '-new';
    await page.getByLabel('Password', { exact: true }).fill(changed);
    await page.getByRole('button', { name: 'Update password', exact: true }).click();
    await expect(page.getByText(/Password updated\./)).toBeVisible();
    const sdk = createClient(api, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    expect(
      (await sdk.auth.signInWithPassword({ email: driverEmail, password })).error,
    ).not.toBeNull();
    expect(
      (await sdk.auth.signInWithPassword({ email: driverEmail, password: changed })).error,
    ).toBeNull();
    const refreshed = await sdk.auth.refreshSession();
    expect(refreshed.error).toBeNull();
    expect(refreshed.data.user?.email).toBe(driverEmail);
    await sdk.auth.signOut({ scope: 'local' });
    await driver.close();
    driver = newContext;
  });
  test('sanitized private photos, host review, real administrator MFA, publication and notifications', async () => {
    const hostPage = await host.newPage();
    await hostPage.goto(origin + '/host/listings/new');
    await hostPage
      .getByLabel('Space name', { exact: true })
      .fill('Persistent local charging space');
    await hostPage.getByRole('button', { name: 'Save draft', exact: true }).click();
    await expect(hostPage).toHaveURL(/\/host\/listings\/[0-9a-f-]+\/edit$/);
    let snapshot = await (await host.request.get(origin + '/api/snapshot')).json();
    const app = snapshot.prelaunch.applications[0];
    expect(app.status).toBe('draft');
    const image = await sharp({
      create: { width: 40, height: 40, channels: 3, background: '#008877' },
    })
      .jpeg()
      .withMetadata({ exif: { IFD0: { Artist: 'private metadata' } } })
      .toBuffer();
    const upload = await host.request.post(origin + '/api/upload', {
      headers: { Origin: origin },
      multipart: { file: { name: 'host.jpg', mimeType: 'image/jpeg', buffer: image } },
    });
    expect(upload.status()).toBe(200);
    const photo = await upload.json();
    expect(photo.key).toBeTruthy();
    const sanitized = await (await host.request.get(photo.url)).body();
    expect((await sharp(sanitized).metadata()).exif).toBeUndefined();
    expect(
      (await anonymous.storage.from('charger-drafts').createSignedUrl(photo.key, 60)).error,
    ).not.toBeNull();
    const ordinary = createClient(api, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    expect(
      (await ordinary.auth.signInWithPassword({ email: hostEmail, password })).error,
    ).toBeNull();
    const hostUser = (await ordinary.auth.getUser()).data.user!;
    expect(
      (await ordinary.storage.from('charger-drafts').createSignedUrl(photo.key, 60)).error,
    ).toBeNull();
    const other = createClient(api, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    expect(
      (await other.auth.signInWithPassword({ email: driverEmail, password: password + '-new' }))
        .error,
    ).toBeNull();
    expect(
      (await other.storage.from('charger-drafts').createSignedUrl(photo.key, 60)).error,
    ).not.toBeNull();
    const details = {
      name: 'Persistent local charging space',
      city: 'Pune',
      area: 'Test neighbourhood',
      lat: 18.52,
      lng: 73.85,
      connector: 'Type 2',
      current: 'AC',
      power: 7.4,
      vehicles: ['car'],
      price: 20000,
      duration: 120,
      description:
        'Authorized fictional test facility inside a disposable local integration project.',
      access: 'Meet the test host at the designated entrance.',
      amenities: ['Parking'],
      manualApproval: false,
      residential: true,
      authorized: true,
      photos: [{ key: photo.key }],
      schedules: [{ day: 1, opens: 360, closes: 1200 }],
    };
    await action(host, 'save_application', { id: app.id, replaceDetails: true, details });
    await action(host, 'submit_application', { id: app.id });
    const before = await (await admin.request.get(origin + '/api/notifications')).json();
    expect(before.items.every((item: { adminScoped: boolean }) => !item.adminScoped)).toBe(true);
    const enroll = await admin.request.post(origin + '/api/account/mfa/enroll', {
      headers: { Origin: origin },
      data: {},
    });
    expect(enroll.status()).toBe(200);
    const factor = await enroll.json();
    const verify = await admin.request.post(origin + '/api/account/mfa/verify', {
      headers: { Origin: origin },
      data: { factorId: factor.factorId, code: totp(factor.secret) },
    });
    expect(verify.status()).toBe(200);
    const queue = await (await admin.request.get(origin + '/api/notifications')).json();
    expect(
      queue.items.some((item: { kind: string }) => item.kind === 'application_submitted'),
    ).toBe(true);
    await action(admin, 'review_application', {
      id: app.id,
      status: 'changes_requested',
      reason: 'Please clarify the access conditions.',
    });
    snapshot = await (await host.request.get(origin + '/api/snapshot')).json();
    expect(snapshot.prelaunch.applications[0].reviewReason).toContain('clarify');
    await action(host, 'save_application', {
      id: app.id,
      details: {
        access: 'The authorized host will meet the visitor at the signed parking entrance.',
      },
    });
    await action(host, 'submit_application', { id: app.id });
    await action(admin, 'review_application', {
      id: app.id,
      status: 'approved',
      reason: 'Reviewed and approved for the prelaunch test.',
    });
    expect(
      (await anonymous.storage.from('charger-drafts').createSignedUrl(photo.key, 60)).error,
    ).toBeNull();
    const inbox = await (await host.request.get(origin + '/api/notifications')).json();
    const item = inbox.items.find(
      (entry: { kind: string }) => entry.kind === 'application_approved',
    );
    expect(item).toBeTruthy();
    expect(
      (
        await driver.request.post(origin + '/api/notifications', {
          headers: { Origin: origin },
          data: { action: 'read', id: item.id },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await host.request.post(origin + '/api/notifications', {
          headers: { Origin: origin },
          data: { action: 'read', id: item.id },
        })
      ).status(),
    ).toBe(200);
    const repeat = await host.request.post(origin + '/api/notifications', {
      headers: { Origin: origin },
      data: { action: 'read', id: item.id },
    });
    expect((await repeat.json()).updatedCount).toBe(0);
    await hostPage.goto(origin + '/notifications');
    await expect(hostPage.getByRole('heading', { name: 'Your notifications' })).toBeVisible();
    expect(hostUser.id).toBe(snapshot.user.id);
    await ordinary.auth.signOut();
    await other.auth.signOut();
  });
});
