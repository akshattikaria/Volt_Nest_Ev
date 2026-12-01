import { test, expect, type BrowserContext, type Browser, type Route } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';
import { randomUUID, createHmac } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import type { HostApplication } from '../src/lib/prelaunch';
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
async function reviewApplication(
  context: BrowserContext,
  input: { id: string; status: 'approved' | 'rejected' | 'changes_requested'; reason: string },
) {
  const response = await host.request.get(origin + '/api/prelaunch');
  expect(response.status()).toBe(200);
  const application = ((await response.json()).applications as HostApplication[]).find(
    (item) => item.id === input.id,
  );
  expect(application, 'The reviewer must use a current submitted version').toBeTruthy();
  return action(context, 'review_application', {
    ...input,
    expectedRevision: application!.revision,
    expectedSubmissionVersion: application!.submissionVersion,
  });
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
test('password recovery survives a remotely revoked browser session', async ({ browser }) => {
  const { context, page, email, id } = await register(browser, 'Recovery session regression');
  try {
    await page.goto(origin + '/forgot-password');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByRole('button', { name: 'Send recovery link', exact: true }).click();
    await expect(page.getByText(/If that address is eligible/)).toBeVisible();
    const recoveryLink = await mailLink(context, email, 'recovery');

    // Another device or an operator can revoke a session while its recovery
    // email is in flight. Keep the stale browser cookie and the new verifier.
    const revoked = localSql(`delete from auth.sessions where user_id='${id}' returning user_id;`);
    expect(revoked).toContain(id);
    await page.goto(recoveryLink);
    await expect(page).toHaveURL(/\/account\/reset-password$/);
    const snapshot = await (await context.request.get(origin + '/api/snapshot')).json();
    expect(snapshot.user.email).toBe(email);
  } finally {
    await context.close();
  }
});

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
  test('sanitized private photos, host review, real administrator MFA, publication and notifications', async ({
    request,
  }) => {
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
    for (const name of ['applications', 'privacy', 'waitlist']) {
      const path = `${origin}/api/prelaunch/queue?queue=${name}`;
      expect([401, 403]).toContain((await request.get(path)).status());
      expect((await driver.request.get(path)).status()).toBe(403);
      expect((await admin.request.get(path)).status()).toBe(403);
    }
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
    await reviewApplication(admin, {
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
    await reviewApplication(admin, {
      id: app.id,
      status: 'approved',
      reason: 'Reviewed and approved for the prelaunch test.',
    });
    expect(
      (await anonymous.storage.from('charger-drafts').createSignedUrl(photo.key, 60)).error,
    ).toBeNull();
    await hostPage.goto(origin + '/explore?city=All+cities&view=list&page=999');
    const listing = hostPage.getByRole('heading', {
      name: 'Persistent local charging space',
      exact: true,
    });
    await expect(listing).toBeVisible();
    await expect(hostPage).toHaveURL((url) => !url.searchParams.has('page'));
    await hostPage.getByRole('button', { name: 'Two-wheelers', exact: true }).click();
    await expect(listing).toHaveCount(0);
    await hostPage.getByRole('button', { name: 'All chargers', exact: true }).click();
    await expect(listing).toBeVisible();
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
    await ordinary.auth.signOut({ scope: 'local' });
    await other.auth.signOut({ scope: 'local' });
  });
  test('independent admin queues retain applied filters after review and account interests stay valid', async () => {
    const snapshot = await (await host.request.get(origin + '/api/snapshot')).json();
    const hostId = snapshot.user.id as string;
    expect(hostId).toMatch(/^[0-9a-f-]{36}$/);
    const application = snapshot.prelaunch.applications.find(
      (entry: { status: string }) => entry.status === 'approved',
    );
    expect(application).toBeTruthy();
    await action(host, 'save_application', {
      id: application.id,
      details: { access: 'The host will meet visitors at the clearly signed test entrance.' },
    });
    await action(host, 'submit_application', { id: application.id });
    await action(host, 'save_application', {
      details: { name: 'Unrelated queue draft', city: 'Pune' },
    });
    // Historical fixtures exist only inside the guarded, disposable local project.
    // Reusing the confirmed owner avoids creating unconfirmed or external email actors.
    localSql(`
      insert into public.privacy_requests(user_id,kind,status,reason,resolution,created_at,resolved_at)
      select '${hostId}'::uuid,'export','fulfilled',
        'Integration privacy history '||lpad(i::text,2,'0'),
        'Historical disposable integration fixture',now()-i*interval '1 minute',now()
      from generate_series(1,27) i;
      insert into public.waitlist(email,city,interest,vehicle,created_at)
      select 'queue-it-'||lpad(i::text,2,'0')||'@example.invalid','Pune','driver','car',
        now()-i*interval '1 minute'
      from generate_series(1,25) i;
    `);

    for (const query of [
      'queue=unknown',
      'queue=privacy&page=0',
      'queue=privacy&page=10001',
      'queue=waitlist&pageSize=51',
      'queue=waitlist&status=pending',
      'queue=applications&status=pending',
      'queue=privacy&status=approved',
    ])
      expect((await admin.request.get(`${origin}/api/prelaunch/queue?${query}`)).status()).toBe(
        400,
      );

    const page = await admin.newPage();
    await page.goto(origin + '/admin');
    const applications = page.getByRole('region', { name: 'Application review', exact: true });
    const privacy = page.getByRole('region', { name: 'Privacy requests', exact: true });
    const waitlist = page.getByRole('region', { name: 'Waitlist', exact: true });
    const applicationPages = applications.getByRole('navigation', {
      name: 'Application review pages',
    });
    const privacyPages = privacy.getByRole('navigation', { name: 'Privacy requests pages' });
    const waitlistPages = waitlist.getByRole('navigation', { name: 'Waitlist pages' });
    await expect(applicationPages.getByRole('status')).toHaveText('Page 1 of 1 · 2 results');
    await expect(privacyPages.getByRole('status')).toHaveText('Page 1 of 2 · 27 results');
    await expect(waitlistPages.getByRole('status')).toHaveText('Page 1 of 2 · 25 results');
    await privacyPages.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(privacyPages.getByRole('status')).toHaveText('Page 2 of 2 · 27 results');
    await expect(
      privacy.getByText('Request: Integration privacy history 27', { exact: true }),
    ).toBeVisible();
    await expect(waitlistPages.getByRole('status')).toHaveText('Page 1 of 2 · 25 results');
    await waitlistPages.getByRole('button', { name: 'Next', exact: true }).click();
    await expect(waitlistPages.getByRole('status')).toHaveText('Page 2 of 2 · 25 results');
    await expect(waitlist.getByText('queue-it-25@example.invalid', { exact: true })).toBeVisible();
    await expect(privacyPages.getByRole('status')).toHaveText('Page 2 of 2 · 27 results');
    await expect(applicationPages.getByRole('status')).toHaveText('Page 1 of 1 · 2 results');

    await applications.getByLabel('Search applications', { exact: true }).fill('Persistent local');
    await applications
      .getByRole('combobox', { name: 'Application status', exact: true })
      .selectOption('submitted');
    await applications.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(applicationPages.getByRole('status')).toHaveText('Page 1 of 1 · 1 result');
    await expect(applications.getByRole('heading', { name: 'Unrelated queue draft' })).toHaveCount(
      0,
    );
    await applications
      .getByLabel('Review reason', { exact: true })
      .fill('Please clarify the entrance instructions for this integration review.');
    await applications.getByRole('button', { name: 'Request changes', exact: true }).click();
    await expect(
      applications.getByText('No applications match this view.', { exact: true }),
    ).toBeVisible();
    await expect(applications.getByLabel('Search applications', { exact: true })).toHaveValue(
      'Persistent local',
    );
    await expect(
      applications.getByRole('combobox', { name: 'Application status', exact: true }),
    ).toHaveValue('submitted');
    await expect(applicationPages.getByRole('status')).toHaveText('Page 1 of 1 · 0 results');
    await expect(applications.getByRole('heading', { name: 'Unrelated queue draft' })).toHaveCount(
      0,
    );
    await expect(privacyPages.getByRole('status')).toHaveText('Page 2 of 2 · 27 results');
    await expect(waitlistPages.getByRole('status')).toHaveText('Page 2 of 2 · 25 results');

    // Unsaved filter text must not silently change the query used by page controls.
    await waitlist.getByLabel('Search waitlist', { exact: true }).fill('no matching entry');
    await waitlistPages.getByRole('button', { name: 'Previous', exact: true }).click();
    await expect(waitlistPages.getByRole('status')).toHaveText('Page 1 of 2 · 25 results');
    await waitlist.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(waitlistPages.getByRole('status')).toHaveText('Page 1 of 1 · 0 results');
    await expect(
      waitlist.getByText('No waitlist entries match this view.', { exact: true }),
    ).toBeVisible();

    // Delay only the review transport. The released request still reaches real Auth/SQL.
    await action(host, 'submit_application', { id: application.id });
    await applications.getByRole('button', { name: 'Refresh applications' }).click();
    await expect(applicationPages.getByRole('status')).toHaveText('Page 1 of 1 · 1 result');
    let reviewHeld = false;
    let releaseReview: () => void = () => {};
    const reviewGate = new Promise<void>((resolve) => {
      releaseReview = resolve;
    });
    const delayedReview = async (route: Route) => {
      const input = route.request().postDataJSON();
      if (input?.action === 'review_application' && input.input?.id === application.id) {
        reviewHeld = true;
        await reviewGate;
      }
      return route.continue();
    };
    await page.route('**/api/action', delayedReview);
    try {
      await applications
        .getByLabel('Review reason', { exact: true })
        .fill('Please check the signed entrance during this concurrent integration review.');
      const reviewed = page.waitForResponse(
        (response) =>
          new URL(response.url()).pathname === '/api/action' &&
          response.request().postDataJSON()?.action === 'review_application',
      );
      await applications.getByRole('button', { name: 'Request changes', exact: true }).click();
      await expect.poll(() => reviewHeld).toBe(true);
      await applications.getByLabel('Search applications', { exact: true }).fill('Unrelated');
      await applications
        .getByRole('combobox', { name: 'Application status', exact: true })
        .selectOption('draft');
      await applications.getByRole('button', { name: 'Search', exact: true }).click();
      await expect(
        applications.getByRole('heading', { name: 'Unrelated queue draft', exact: true }),
      ).toBeVisible();
      const refreshed = page.waitForResponse((response) => {
        const url = new URL(response.url());
        return (
          url.pathname === '/api/prelaunch/queue' &&
          url.searchParams.get('queue') === 'applications' &&
          url.searchParams.get('q') === 'Unrelated' &&
          url.searchParams.get('status') === 'draft'
        );
      });
      releaseReview();
      expect((await reviewed).status()).toBe(200);
      expect((await refreshed).status()).toBe(200);
      await expect(applications.getByLabel('Search applications', { exact: true })).toHaveValue(
        'Unrelated',
      );
      await expect(
        applications.getByRole('combobox', { name: 'Application status', exact: true }),
      ).toHaveValue('draft');
      await expect(applicationPages.getByRole('status')).toHaveText('Page 1 of 1 · 1 result');
      await expect(
        applications.getByRole('heading', { name: 'Unrelated queue draft', exact: true }),
      ).toBeVisible();
    } finally {
      releaseReview();
      await page.unroute('**/api/action', delayedReview);
    }

    // One synthesized transport failure checks recovery; the retry uses actual services.
    let searchAttempts = 0;
    const transientFailure = async (route: Route) => {
      const url = new URL(route.request().url());
      if (
        url.searchParams.get('queue') === 'waitlist' &&
        url.searchParams.get('q') === 'queue-it-25'
      ) {
        searchAttempts++;
        if (searchAttempts === 1)
          return route.fulfill({
            status: 502,
            json: { error: 'Temporary queue connection failure. Please retry.' },
          });
      }
      return route.continue();
    };
    await page.route('**/api/prelaunch/queue*', transientFailure);
    try {
      await waitlist.getByLabel('Search waitlist', { exact: true }).fill('queue-it-25');
      await waitlist.getByRole('button', { name: 'Search', exact: true }).click();
      await expect(waitlist.getByRole('alert')).toHaveText(
        'Temporary queue connection failure. Please retry.',
      );
      const retried = page.waitForResponse((response) => {
        const url = new URL(response.url());
        return (
          url.pathname === '/api/prelaunch/queue' &&
          url.searchParams.get('queue') === 'waitlist' &&
          url.searchParams.get('q') === 'queue-it-25'
        );
      });
      await waitlist.getByRole('button', { name: 'Refresh waitlist' }).click();
      expect((await retried).status()).toBe(200);
      await expect(waitlistPages.getByRole('status')).toHaveText('Page 1 of 1 · 1 result');
      await expect(
        waitlist.getByText('queue-it-25@example.invalid', { exact: true }),
      ).toBeVisible();
      await expect(waitlist.getByRole('alert')).toHaveCount(0);
      expect(searchAttempts).toBe(2);
    } finally {
      await page.unroute('**/api/prelaunch/queue*', transientFailure);
    }

    const account = await driver.newPage();
    await account.goto(origin + '/account');
    await account
      .getByRole('combobox', { name: 'I’m interested as', exact: true })
      .selectOption('host');
    await account
      .getByRole('combobox', { name: 'Vehicle category', exact: true })
      .selectOption('none');
    await account.getByRole('button', { name: 'Save preferences', exact: true }).click();
    await expect(
      account.getByRole('status').filter({ hasText: 'Your profile has been updated' }),
    ).toBeVisible();
    await account.reload();
    await expect(
      account.getByRole('combobox', { name: 'Vehicle category', exact: true }),
    ).toHaveValue('none');
    await account
      .getByRole('combobox', { name: 'I’m interested as', exact: true })
      .selectOption('driver');
    await expect(
      account.getByRole('combobox', { name: 'Vehicle category', exact: true }),
    ).toHaveValue('car');
    await account.getByRole('button', { name: 'Save preferences', exact: true }).click();
    await expect(
      account.getByRole('status').filter({ hasText: 'Your profile has been updated' }),
    ).toBeVisible();
    await account.reload();
    await expect(
      account.getByRole('combobox', { name: 'I’m interested as', exact: true }),
    ).toHaveValue('driver');
    await expect(
      account.getByRole('combobox', { name: 'Vehicle category', exact: true }),
    ).toHaveValue('car');

    // Revoke a genuine operator privilege, rather than replacing the denial response.
    const adminSnapshot = await (await admin.request.get(origin + '/api/snapshot')).json();
    const adminId = adminSnapshot.user.id as string;
    expect(adminId).toMatch(/^[0-9a-f-]{36}$/);
    await expect(
      privacy.getByText('Request: Integration privacy history 27', { exact: true }),
    ).toBeVisible();
    localSql(`update public.profiles set is_admin=false where id='${adminId}';`);
    try {
      const denied = page.waitForResponse((response) => {
        const url = new URL(response.url());
        return (
          url.pathname === '/api/prelaunch/queue' && url.searchParams.get('queue') === 'privacy'
        );
      });
      await privacy.getByRole('button', { name: 'Refresh privacy requests' }).click();
      expect((await denied).status()).toBe(403);
      await expect(privacy.getByRole('alert')).toBeVisible();
      await expect(privacy.getByText(/^Request: Integration privacy history/)).toHaveCount(0);
      await expect(privacy.getByRole('navigation', { name: 'Privacy requests pages' })).toHaveCount(
        0,
      );
    } finally {
      localSql(`update public.profiles set is_admin=true where id='${adminId}';`);
    }
  });
  test('publication controls protect hidden listings through pause, moderation and reapproval', async ({
    browser,
    request,
  }) => {
    const name = 'Persistent local charging space';
    async function currentApplication() {
      const snapshot = await (await host.request.get(origin + '/api/snapshot')).json();
      const application = (snapshot.prelaunch.applications as HostApplication[]).find(
        (entry) => entry.details.name === name,
      );
      if (!application?.publication) throw new Error('Publication metadata was not returned');
      return { ...application, publication: application.publication };
    }
    const application = await currentApplication();
    await action(host, 'submit_application', { id: application.id });
    await reviewApplication(admin, {
      id: application.id,
      status: 'approved',
      reason: 'Approved for the isolated publication-control journey.',
    });
    const initial = await currentApplication();
    const listingId = initial.listingId!;
    const photoKey = initial.details.photos![0].key;
    expect(listingId).toMatch(/^[0-9a-f-]{36}$/);
    expect(initial.publication.publicVisible).toBe(true);

    const owner = createClient(api, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      // This journey deliberately spans several review cycles. The local Auth
      // token lifetime is only one minute, so keep the genuine owner session fresh.
      auth: { persistSession: false, autoRefreshToken: true },
    });
    const weakAdmin = createClient(api, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const publicContext = await browser.newContext();
    const publicPage = await publicContext.newPage();
    const hostPage = await host.newPage();
    const adminPage = await admin.newPage();
    const errors: string[] = [];
    for (const page of [publicPage, hostPage, adminPage])
      page.on('pageerror', (error) => errors.push(error.message));

    async function publicVisibility(visible: boolean) {
      const detail = await anonymous.rpc('prelaunch_listing', { listing_id: listingId });
      expect(detail.error).toBeNull();
      if (visible) expect(detail.data?.id).toBe(listingId);
      else expect(detail.data).toBeNull();
      const discovery = await anonymous.rpc('prelaunch_listings', {
        page_number: 1,
        page_size: 100,
      });
      expect(discovery.error).toBeNull();
      expect(
        (discovery.data.listings as { id: string }[]).some((entry) => entry.id === listingId),
      ).toBe(visible);
      for (const [table, column] of [
        ['charger_listings', 'id'],
        ['connectors', 'listing_id'],
        ['availability_schedules', 'listing_id'],
      ] as const) {
        const rows = await anonymous.from(table).select(column).eq(column, listingId);
        expect(rows.error).toBeNull();
        expect(rows.data!.length > 0, `Public ${table} visibility`).toBe(visible);
      }
      // A new signature must follow the current publication state. URLs issued
      // before a pause are deliberately not treated as immediately revocable.
      const signed = await anonymous.storage.from('charger-drafts').createSignedUrl(photoKey, 60);
      if (visible) expect(signed.error).toBeNull();
      else expect(signed.error).not.toBeNull();
      expect(
        (await owner.storage.from('charger-drafts').createSignedUrl(photoKey, 60)).error,
      ).toBeNull();
    }
    async function confirm(page: typeof hostPage) {
      const dialog = page.getByRole('alertdialog');
      await expect(dialog).toBeVisible();
      await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();
      await expect(dialog).toBeHidden();
    }
    const hostRow = hostPage.locator('article').filter({
      has: hostPage.getByRole('heading', { name, exact: true }),
    });
    const hostPublication = hostRow.getByRole('region', {
      name: 'Listing publication',
      exact: true,
    });
    const applications = adminPage.getByRole('region', { name: 'Application review', exact: true });
    const adminRow = applications.locator('article').filter({
      has: adminPage.getByRole('heading', { name, exact: true }),
    });
    const moderation = adminRow.getByRole('region', { name: 'Listing moderation', exact: true });
    const suspensionReason = 'Review the changed entrance instructions before publication resumes.';
    const reinstatementReason = 'Review completed; the host can choose when to publish again.';

    try {
      expect(
        (await owner.auth.signInWithPassword({ email: hostEmail, password })).error,
      ).toBeNull();
      const administrator = await (await admin.request.get(origin + '/api/snapshot')).json();
      expect(
        (
          await weakAdmin.auth.signInWithPassword({
            email: administrator.user.email,
            password,
          })
        ).error,
      ).toBeNull();
      const weakModeration = await weakAdmin.rpc('prelaunch_publication_action', {
        action_name: 'moderate_publication',
        payload: {
          id: application.id,
          suspended: true,
          reason: suspensionReason,
          expectedVersion: initial.publication.version,
        },
      });
      expect(weakModeration.error?.code).toBe('42501');
      expect(
        (
          await request.post(origin + '/api/action', {
            headers: { Origin: origin },
            data: {
              action: 'set_publication',
              input: {
                id: application.id,
                paused: true,
                expectedVersion: initial.publication.version,
              },
            },
          })
        ).status(),
      ).toBe(401);
      expect(
        (
          await driver.request.post(origin + '/api/action', {
            headers: { Origin: origin },
            data: {
              action: 'set_publication',
              input: {
                id: application.id,
                paused: true,
                expectedVersion: initial.publication.version,
              },
            },
          })
        ).status(),
      ).toBe(403);
      await publicVisibility(true);
      await action(driver, 'toggle_saved', { listingId });
      await hostPage.goto(origin + '/host');
      await hostPublication.getByRole('button', { name: 'Pause listing', exact: true }).click();
      await confirm(hostPage);
      await expect(hostPublication.getByText('Hidden from Explore', { exact: true })).toBeVisible();
      const paused = await currentApplication();
      expect(paused.publication.hostPaused).toBe(true);
      expect(paused.publication.version).toBe(initial.publication.version + 1);
      const replay = await action(host, 'set_publication', {
        id: application.id,
        paused: true,
        expectedVersion: initial.publication.version,
      });
      expect(replay.publication.version).toBe(paused.publication.version);
      const stale = await host.request.post(origin + '/api/action', {
        headers: { Origin: origin },
        data: {
          action: 'set_publication',
          input: {
            id: application.id,
            paused: false,
            expectedVersion: initial.publication.version,
          },
        },
      });
      expect(stale.status()).toBe(409);
      await publicVisibility(false);
      await publicPage.goto(`${origin}/chargers/${listingId}`);
      await expect(
        publicPage.getByRole('heading', { name: 'Charging space unavailable.', exact: true }),
      ).toBeVisible();
      await expect(publicPage.getByRole('heading', { name, exact: true })).toHaveCount(0);
      const savedSnapshot = await (await driver.request.get(origin + '/api/snapshot')).json();
      expect(savedSnapshot.prelaunch.savedIds).toContain(listingId);
      expect(
        savedSnapshot.prelaunch.savedListings.some(
          (entry: { id: string }) => entry.id === listingId,
        ),
      ).toBe(false);
      expect(savedSnapshot.listings.some((entry: { id: string }) => entry.id === listingId)).toBe(
        false,
      );
      const driverPage = await driver.newPage();
      await driverPage.goto(origin + '/dashboard');
      await expect(
        driverPage.getByText(
          'Some saved spaces are currently unavailable. They will reappear here if publication resumes.',
          { exact: true },
        ),
      ).toBeVisible();
      await expect(driverPage.getByText(name, { exact: true })).toHaveCount(0);
      await driverPage
        .getByRole('button', { name: 'Remove unavailable saves', exact: true })
        .click();
      await confirm(driverPage);
      await expect(
        driverPage.getByText(
          'Some saved spaces are currently unavailable. They will reappear here if publication resumes.',
          { exact: true },
        ),
      ).toHaveCount(0);
      const cleaned = await (await driver.request.get(origin + '/api/snapshot')).json();
      expect(cleaned.prelaunch.savedIds).not.toContain(listingId);
      expect((await action(driver, 'clear_unavailable_saved', {})).removedCount).toBe(0);
      expect(
        (
          await driver.request.post(origin + '/api/action', {
            headers: { Origin: origin },
            data: { action: 'toggle_saved', input: { listingId } },
          })
        ).ok(),
      ).toBe(false);

      await hostPublication.getByRole('button', { name: 'Resume listing', exact: true }).click();
      await confirm(hostPage);
      await expect(hostPublication.getByText('Visible in Explore', { exact: true })).toBeVisible();
      await publicVisibility(true);
      await publicPage.goto(`${origin}/chargers/${listingId}`);
      await expect(publicPage.getByRole('heading', { name, exact: true })).toBeVisible();

      await adminPage.goto(origin + '/admin');
      await expect(moderation).toBeVisible();
      await moderation
        .getByRole('textbox', { name: 'Listing moderation reason', exact: true })
        .fill(suspensionReason);
      await moderation.getByRole('button', { name: 'Suspend listing', exact: true }).click();
      await confirm(adminPage);
      await expect(moderation.getByText('Administrator suspended', { exact: true })).toBeVisible();
      const suspended = await currentApplication();
      expect(suspended.publication.adminSuspended).toBe(true);
      const suspensionReplay = await action(admin, 'moderate_publication', {
        id: application.id,
        suspended: true,
        reason: suspensionReason,
        expectedVersion: suspended.publication.version - 1,
      });
      expect(suspensionReplay.publication.version).toBe(suspended.publication.version);
      await publicPage.goto(`${origin}/chargers/${listingId}`);
      await expect(
        publicPage.getByRole('heading', { name: 'Charging space unavailable.', exact: true }),
      ).toBeVisible();
      await expect(publicPage.getByText(name, { exact: true })).toHaveCount(0);
      await expect(publicPage.getByText(suspensionReason, { exact: true })).toHaveCount(0);
      await hostPage.reload();
      await expect(hostPublication.getByText(suspensionReason, { exact: true })).toBeVisible();
      const bypass = await host.request.post(origin + '/api/action', {
        headers: { Origin: origin },
        data: {
          action: 'set_publication',
          input: {
            id: application.id,
            paused: false,
            expectedVersion: suspended.publication.version,
          },
        },
      });
      expect(bypass.status()).toBe(403);
      await action(host, 'save_application', {
        id: application.id,
        details: {
          access: 'The authorized host will meet visitors at the updated signed entrance.',
        },
      });
      await action(host, 'submit_application', { id: application.id });
      await reviewApplication(admin, {
        id: application.id,
        status: 'approved',
        reason: 'Application content re-reviewed; publication moderation remains separate.',
      });
      const reapproved = await currentApplication();
      expect(reapproved.status).toBe('approved');
      expect(reapproved.publication.adminSuspended).toBe(true);
      expect(reapproved.publication.publicVisible).toBe(false);
      await publicVisibility(false);
      await hostPage.reload();
      await hostPublication.getByRole('button', { name: 'Pause listing', exact: true }).click();
      await confirm(hostPage);
      await expect(
        hostPublication.getByRole('button', { name: 'Resume listing', exact: true }),
      ).toBeDisabled();

      await applications.getByRole('button', { name: 'Refresh applications' }).click();
      await expect(moderation.getByText('Host paused', { exact: true })).toBeVisible();
      await moderation
        .getByRole('textbox', { name: 'Listing moderation reason', exact: true })
        .fill(reinstatementReason);
      await moderation.getByRole('button', { name: 'Reinstate listing', exact: true }).click();
      await confirm(adminPage);
      const reinstated = await currentApplication();
      expect(reinstated.publication).toMatchObject({
        hostPaused: true,
        adminSuspended: false,
        publicVisible: false,
      });
      await publicVisibility(false);
      await hostPage.reload();
      await expect(hostPublication.getByText(reinstatementReason, { exact: true })).toBeVisible();
      await hostPublication.getByRole('button', { name: 'Resume listing', exact: true }).click();
      await confirm(hostPage);
      await expect(hostPublication.getByText('Visible in Explore', { exact: true })).toBeVisible();
      await publicVisibility(true);

      const inbox = await (await host.request.get(origin + '/api/notifications')).json();
      for (const kind of ['publication_suspended', 'publication_reinstated']) {
        const notification = inbox.items.find((item: { kind: string }) => item.kind === kind);
        expect(notification).toBeTruthy();
        expect(notification.href).toBe(`/host/listings/${application.id}/edit`);
        expect(notification.body).not.toContain(suspensionReason);
        expect(notification.body).not.toContain(reinstatementReason);
      }
      const otherInbox = await (await driver.request.get(origin + '/api/notifications')).json();
      expect(
        otherInbox.items.some((item: { kind: string }) => item.kind.startsWith('publication_')),
      ).toBe(false);
      expect(errors).toEqual([]);
    } finally {
      await owner.auth.signOut({ scope: 'local' });
      await weakAdmin.auth.signOut({ scope: 'local' });
      await publicContext.close();
      await hostPage.close();
      await adminPage.close();
    }
  });

  test('audit regressions enforce upload budgets and exact review versions while publishing boundary schedules', async () => {
    const health = await host.request.get(origin + '/api/health/ready');
    expect(health.status()).toBe(200);
    const image = await sharp({
      create: { width: 40, height: 40, channels: 3, background: '#008877' },
    })
      .png()
      .toBuffer();
    // This is the disposable local stack only. Its prior journey uploaded the
    // host's first photo; reaching a count budget must deny further admission.
    localSql('update public.photo_upload_policy set account_objects=1 where id=true;');
    try {
      const denied = await host.request.post(origin + '/api/upload', {
        headers: { Origin: origin },
        multipart: { file: { name: 'over-budget.png', mimeType: 'image/png', buffer: image } },
      });
      expect(denied.status()).toBe(429);
      expect((await denied.json()).error).toContain('limit');
    } finally {
      localSql('update public.photo_upload_policy set account_objects=60 where id=true;');
    }
    const snapshot = await (await host.request.get(origin + '/api/snapshot')).json();
    const original = (snapshot.prelaunch.applications as HostApplication[]).find(
      (a) => a.details.photos?.length,
    );
    expect(original).toBeTruthy();
    const draft = (await action(host, 'save_application', {
      details: {
        ...original!.details,
        name: 'Audit boundary charging space',
        price: 80000,
        duration: 30,
        photos: original!.details.photos!.map(({ key }) => ({ key })),
        schedules: [
          { day: 1, opens: 1410, closes: 1440 },
          { day: 2, opens: 0, closes: 30 },
        ],
      },
    })) as HostApplication;
    const malformed = await host.request.post(origin + '/api/action', {
      headers: { Origin: origin },
      data: { action: 'save_application', input: { id: draft.id, details: { schedules: [{}] } } },
    });
    expect(malformed.status()).toBe(400);
    const first = (await action(host, 'submit_application', { id: draft.id })) as HostApplication;
    const review = (application: HostApplication, status: 'approved' | 'changes_requested') => ({
      id: application.id,
      status,
      reason: 'Review the exact current facility information before publication.',
      expectedRevision: application.revision,
      expectedSubmissionVersion: application.submissionVersion,
    });
    await action(admin, 'review_application', review(first, 'changes_requested'));
    const resubmitted = (await action(host, 'submit_application', {
      id: draft.id,
    })) as HostApplication;
    expect(resubmitted.revision).toBe(first.revision);
    expect(resubmitted.submissionVersion).toBeGreaterThan(first.submissionVersion);
    const staleDecision = async (application: HostApplication) => {
      const response = await admin.request.post(origin + '/api/action', {
        headers: { Origin: origin },
        data: { action: 'review_application', input: review(application, 'approved') },
      });
      expect(response.status()).toBe(409);
    };
    await staleDecision(first);
    await action(admin, 'review_application', review(resubmitted, 'changes_requested'));
    await action(host, 'save_application', {
      id: draft.id,
      details: { access: 'Meet the authorized host at the newly marked parking entrance.' },
    });
    const edited = (await action(host, 'submit_application', { id: draft.id })) as HostApplication;
    expect(edited.revision).toBeGreaterThan(resubmitted.revision);
    await staleDecision(resubmitted);
    const approved = (await action(
      admin,
      'review_application',
      review(edited, 'approved'),
    )) as HostApplication;
    expect(approved.status).toBe('approved');
    expect(approved.publication?.publicVisible).toBe(true);
    const page = await host.newPage();
    try {
      await page.goto(origin + '/explore?city=All+cities&view=list');
      await expect(
        page.getByRole('heading', { name: 'Audit boundary charging space', exact: true }),
      ).toBeVisible();
      const rows = await anonymous
        .from('availability_schedules')
        .select('opens_minute,closes_minute')
        .eq('listing_id', approved.listingId!);
      expect(rows.error).toBeNull();
      expect(rows.data).toEqual(
        expect.arrayContaining([
          { opens_minute: 1410, closes_minute: 1440 },
          { opens_minute: 0, closes_minute: 30 },
        ]),
      );
    } finally {
      await page.close();
    }
  });
});
