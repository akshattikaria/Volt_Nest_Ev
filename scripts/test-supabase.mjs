// Actual local Supabase HTTP integration. Never reads a hosted project URL or sends external mail.
import { spawn, spawnSync } from 'node:child_process';
import { mkdir, readFile, writeFile, cp, rm } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const cache = resolve(root, 'node_modules/.cache/voltnest-integration');
const project = 'voltnest-it';
const childEnv = { ...process.env };
for (const key of [
  'DOCKER_HOST',
  'DOCKER_CONTEXT',
  'DOCKER_TLS',
  'DOCKER_TLS_VERIFY',
  'DOCKER_CERT_PATH',
])
  delete childEnv[key];
const docker = ['--host=unix:///var/run/docker.sock'];
const cli = ['--yes', 'supabase@3.0.0'];
const command = (bin, args, options = {}) =>
  spawnSync(bin, args, { cwd: root, env: childEnv, encoding: 'utf8', ...options });
// Some managed Docker clients inject proxy variables into every container.
// BusyBox wget ignores no_proxy. Its loopback-only health probes need -Y off,
// while the services retain their normal outbound proxy and TLS configuration.
async function configureLocalHealthChecks() {
  if (process.env.VOLTNEST_LOCAL_HEALTH_CHECKS !== '1') return;
  const resolved = command('sh', ['-c', 'command -v docker']);
  const executable = resolved.stdout?.trim();
  if (resolved.status !== 0 || !executable?.startsWith('/'))
    throw new Error('Could not locate the Docker client for local health checks.');
  const bin = resolve(cache, 'bin');
  await mkdir(bin, { recursive: true });
  await writeFile(
    resolve(bin, 'docker'),
    `#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
const args = process.argv.slice(2);
for (let index = 0; index < args.length; index++) {
  const value = args[index];
  if (value === '--health-cmd' && /^wget .*http:\\/\\/127\\.0\\.0\\.1:\\d+\\//.test(args[index + 1] ?? '')) {
    args[index + 1] = args[index + 1].replace('wget ', 'wget -Y off ');
  }
  if (value.startsWith('--health-cmd=') && /^--health-cmd=wget .*http:\\/\\/127\\.0\\.0\\.1:\\d+\\//.test(value)) {
    args[index] = value.replace('wget ', 'wget -Y off ');
  }
}
const result = spawnSync(${JSON.stringify(executable)}, args, { stdio: 'inherit' });
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
`,
    { mode: 0o700 },
  );
  childEnv.PATH = `${bin}:${childEnv.PATH}`;
}
const run = async (bin, args, log) => {
  const proc = spawn(bin, args, { cwd: root, env: childEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  let text = '';
  proc.stdout.on('data', (b) => (text += b));
  proc.stderr.on('data', (b) => (text += b));
  const code = await new Promise((resolve, reject) => {
    proc.on('error', reject);
    proc.on('exit', resolve);
  });
  if (log) await writeFile(resolve(cache, log), text, { mode: 0o600 });
  if (code !== 0) {
    const safe = text
      .split(/\r?\n/)
      .filter(
        (line) =>
          /error|failed|invalid|unexpected|no space|refused|unhealthy/i.test(line) &&
          !/token|key|password|secret|authorization|eyJ|sb_secret|postgres(?:ql)?:\/\//i.test(line),
      )
      .slice(-12);
    for (const line of safe) console.error(line.slice(0, 400));
  }
  if (code !== 0)
    throw new Error(
      `${bin} failed (${code}). Inspect the ignored local integration log; provider secrets are not printed.`,
    );
  return text;
};
const smokeOnly = process.argv.includes('--stack-only');
let started = false;
try {
  await configureLocalHealthChecks();
  const healthy = command('docker', [...docker, 'info', '--format', '{{.ServerVersion}}']);
  if (healthy.status !== 0)
    throw new Error('A working local Docker daemon is required. No hosted fallback is used.');
  const existing = command('docker', [
    ...docker,
    'ps',
    '-a',
    '--filter',
    `name=supabase_db_${project}`,
    '--format',
    '{{.Names}}',
  ]);
  if (existing.stdout.trim())
    throw new Error(
      'The dedicated integration stack already exists. Stop it deliberately before this disposable test; no existing stack was reset.',
    );
  await mkdir(resolve(cache, 'supabase'), { recursive: true });
  let config = await readFile(resolve(root, 'supabase/config.toml'), 'utf8');
  if (/\[auth\.email\.smtp\]|\[auth\.hook\.send_email\]/.test(config))
    throw new Error(
      'Integration tests require local email capture; custom SMTP or email hooks are refused.',
    );
  config = config
    .replace('project_id = "voltnest"', `project_id = "${project}"`)
    .replaceAll('54321', '54331')
    .replaceAll('54322', '54332')
    .replaceAll('54320', '54330')
    .replaceAll('54323', '54333')
    .replaceAll('54324', '54334')
    .replaceAll('http://localhost:3000', 'http://127.0.0.1:3003')
    .replaceAll('http://127.0.0.1:3000', 'http://127.0.0.1:3003')
    .replace('jwt_expiry = 3600', 'jwt_expiry = 60')
    .replace('max_frequency = "1m0s"', 'max_frequency = "1s"');
  config +=
    '\n[auth.rate_limit]\nemail_sent = 1000\nsign_in_sign_ups = 1000\ntoken_verifications = 1000\n\n[realtime]\nenabled = false\n\n[edge_runtime]\nenabled = false\n';
  await writeFile(resolve(cache, 'supabase/config.toml'), config);
  await rm(resolve(cache, 'supabase/migrations'), { recursive: true, force: true });
  await cp(resolve(root, 'supabase/migrations'), resolve(cache, 'supabase/migrations'), {
    recursive: true,
  });
  console.log(
    'Starting isolated local Auth, PostgreSQL, Storage and email capture. No hosted services are used.',
  );
  // CLI output contains local API keys. Capture it privately instead of publishing it to CI logs.
  started = true;
  await run(
    'npx',
    [
      ...cli,
      'start',
      '--workdir',
      cache,
      '-x',
      'realtime,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor',
    ],
    'stack-start.log',
  );
  const raw = await run(
    'npx',
    [...cli, 'status', '--workdir', cache, '--output', 'json'],
    'stack-status.json',
  );
  const parsedStatus = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
  function findStatus(value) {
    if (!value || typeof value !== 'object') return null;
    if (value.API_URL || value.api_url) return value;
    for (const child of Object.values(value)) {
      const result = findStatus(child);
      if (result) return result;
    }
    return null;
  }
  const status = findStatus(parsedStatus);
  if (!status) {
    console.error('Unexpected status field names:', Object.keys(parsedStatus).join(', '));
    throw new Error('Local CLI did not return its API configuration.');
  }

  const api = status.API_URL ?? status.api_url;
  const anon = status.ANON_KEY ?? status.anon_key ?? status.PUBLISHABLE_KEY;
  const service = status.SERVICE_ROLE_KEY ?? status.service_role_key ?? status.SECRET_KEY;
  if (api !== 'http://127.0.0.1:54331' || !anon || !service)
    throw new Error('Unexpected local API configuration. Refusing to test another project.');
  if (smokeOnly) {
    console.log('Local core services started successfully.');
  } else {
    Object.assign(childEnv, {
      APP_MODE: 'supabase',
      APP_ORIGIN: 'http://127.0.0.1:3003',
      PUBLIC_CONTACT_EMAIL: 'privacy@example.invalid',
      NEXT_PUBLIC_SUPABASE_URL: api,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: anon,
      SUPABASE_SERVICE_ROLE_KEY: service,
      RATE_LIMIT_SECRET: randomBytes(32).toString('hex'),
      ALLOW_LOCAL_AUTH_WITHOUT_CAPTCHA: 'true',
      AUTH_CAPTCHA_ENABLED: 'false',
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: '',
      ADS_ENABLED: 'false',
      ADS_CMP_ENABLED: 'false',
      NEXT_TELEMETRY_DISABLED: '1',
      VOLTNEST_INTEGRATION_LOCAL: 'true',
      VOLTNEST_INTEGRATION_MAIL_URL: 'http://127.0.0.1:54334',
    });
    const test = spawn(
      process.execPath,
      [
        resolve(root, 'node_modules/@playwright/test/cli.js'),
        'test',
        '--config=playwright.integration.config.ts',
      ],
      { cwd: root, env: childEnv, stdio: 'inherit' },
    );
    const code = await new Promise((resolve, reject) => {
      test.on('error', reject);
      test.on('exit', resolve);
    });
    if (code !== 0) throw new Error('Local Supabase browser integration tests failed.');
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (started) {
    console.log('Stopping only the dedicated voltnest-it test stack.');
    try {
      await run('npx', [...cli, 'stop', '--workdir', cache, '--no-backup'], 'stack-stop.log');
    } catch {
      console.error('Cleanup needs attention: inspect the dedicated voltnest-it stack.');
      process.exitCode = 1;
    }
  }
}
