import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const port = 4311;
// PW_CHANNEL=msedge (or chrome) uses an installed browser instead of downloading one.
const channel = process.env.PW_CHANNEL;
const browser = channel ? { channel } : {};
// A new database each time, away from the one you work with.
const database = path.join(tmpdir(), `kpi-portal-e2e-${process.pid}.db`).replaceAll('\\', '/');

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  timeout: 30_000,
  use: { baseURL: `http://127.0.0.1:${port}`, locale: 'en-US', colorScheme: 'light', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], ...browser } },
    { name: 'phone', use: { ...devices['Pixel 7'], ...browser } },
  ],
  webServer: {
    command: `npm run build && node scripts/py.mjs -m uvicorn app.main:create_app --factory --port ${port}`,
    url: `http://127.0.0.1:${port}/api/session`,
    env: { DATABASE_URL: `sqlite:///${database}` },
  },
});
