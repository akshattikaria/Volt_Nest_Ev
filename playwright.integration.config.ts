import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';
if (
  process.env.VOLTNEST_INTEGRATION_LOCAL !== 'true' ||
  process.env.NEXT_PUBLIC_SUPABASE_URL !== 'http://127.0.0.1:54331'
)
  throw new Error(
    'Use npm run test:integration. This suite accepts only the dedicated local Supabase project.',
  );
export default defineConfig({
  testDir: './e2e-integration',
  fullyParallel: false,
  workers: 1,
  timeout: 180000,
  expect: { timeout: 15000 },
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:3003',
    ...devices['Desktop Chrome'],
    actionTimeout: 20000,
    trace: 'off',
    screenshot: 'only-on-failure',
    launchOptions: {
      executablePath:
        process.env.PLAYWRIGHT_CHROMIUM_PATH ||
        (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
      args: ['--no-sandbox'],
    },
  },
  webServer: {
    command: 'npm run dev -- --port 3003',
    url: 'http://127.0.0.1:3003',
    reuseExistingServer: false,
    timeout: 120000,
  },
});
