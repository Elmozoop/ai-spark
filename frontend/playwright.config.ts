import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/* Own ports and a throwaway database, so the tests never touch a running app or its history. */
const WEB = 'http://localhost:3100';
const API = 'http://localhost:8100';
const backend = path.join(__dirname, '..', 'backend');
const venv = ['.venv/Scripts/python.exe', '.venv/bin/python'].map((p) => path.join(backend, p)).find(existsSync);

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  expect: { timeout: 15_000 },
  workers: 2, // the API analyses two documents at a time
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: WEB,
    // Set PLAYWRIGHT_CHANNEL=msedge or chrome to use an installed browser.
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: `"${venv ?? 'python'}" -m uvicorn main:app --port 8100`,
      cwd: backend,
      url: `${API}/api/health`,
      env: { ALLOWED_ORIGINS: WEB, SATYA_DB_PATH: path.join(tmpdir(), `satya-e2e-${process.pid}.db`) },
      timeout: 60_000,
    },
    {
      command: 'npm run build && npm run start -- --port 3100',
      url: WEB,
      env: { NEXT_PUBLIC_API_URL: API, NEXT_DIST_DIR: '.next-e2e' },
      timeout: 180_000,
    },
  ],
});
