import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import type * as PlaywrightTest from '@playwright/test';

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync('/opt/ms-playwright')) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = '/opt/ms-playwright';
}

const localRequire = createRequire(resolve(process.cwd(), 'package.json'));
const { chromium, defineConfig } = localRequire('@playwright/test') as typeof PlaywrightTest;

const localVenvUvicorn = resolve(process.cwd(), '.venv/bin/uvicorn');
const uvicornBin = existsSync(localVenvUvicorn) ? localVenvUvicorn : 'uvicorn';

const backendEnv: Record<string, string> = {};
for (const [key, value] of Object.entries(process.env)) {
  if (typeof value === 'string') {
    backendEnv[key] = value;
  }
}
backendEnv.LUMEN_WORKER_MODE = 'mock';

let managedChromiumPath = '';
try {
  managedChromiumPath = chromium.executablePath();
} catch {
  managedChromiumPath = '';
}

const systemChromePath = '/usr/bin/google-chrome';
const fallbackExecutablePath =
  (!managedChromiumPath || !existsSync(managedChromiumPath)) && existsSync(systemChromePath)
    ? systemChromePath
    : undefined;

const apiPort = process.env.LUMEN_E2E_API_PORT || '8000';
const webPort = process.env.LUMEN_E2E_WEB_PORT || '4173';
const hasCustomPorts = Boolean(process.env.LUMEN_E2E_API_PORT || process.env.LUMEN_E2E_WEB_PORT);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 1,
  workers: 1,
  timeout: 45_000,
  expect: {
    timeout: 15_000,
  },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://127.0.0.1:${webPort}`,
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: {
      ...(fallbackExecutablePath ? { executablePath: fallbackExecutablePath } : {}),
      args: ['--disable-dev-shm-usage', '--disable-gpu'],
    },
  },
  projects: [
    {
      name: 'chromium',
      use: {
        browserName: 'chromium',
        ...(fallbackExecutablePath ? {} : { channel: 'chromium' }),
      },
    },
  ],
  webServer: [
    {
      command: `${uvicornBin} apps.api.main:app --host 127.0.0.1 --port ${apiPort}`,
      url: `http://127.0.0.1:${apiPort}/v1/health`,
      reuseExistingServer: !process.env.CI && !hasCustomPorts,
      timeout: 60_000,
      env: backendEnv,
    },
    {
      command: `pnpm --filter web preview --host 127.0.0.1 --port ${webPort}`,
      url: `http://127.0.0.1:${webPort}`,
      reuseExistingServer: !process.env.CI && !hasCustomPorts,
      timeout: 60_000,
    },
  ],
});
