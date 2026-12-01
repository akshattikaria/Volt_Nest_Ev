import { defineConfig, devices } from '@playwright/test';
import { existsSync } from 'node:fs';
export default defineConfig({
  testDir: './e2e-prelaunch',
  fullyParallel: false,
  workers: 1,
  timeout: 45000,
  reporter: [['list']],
  expect: { timeout: 10000 },
  use: {
    baseURL: 'http://127.0.0.1:3002',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: {
      executablePath:
        process.env.PLAYWRIGHT_CHROMIUM_PATH ||
        (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
      args: ['--no-sandbox'],
    },
  },
  projects: [
    { name: 'prelaunch-desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'prelaunch-mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run dev -- --port 3002',
    url: 'http://127.0.0.1:3002',
    reuseExistingServer: false,
    env: { APP_MODE: 'preview', ADS_ENABLED: 'false', NEXT_TELEMETRY_DISABLED: '1' },
    timeout: 120000,
  },
});
