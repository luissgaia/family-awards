import { defineConfig } from '@playwright/test';

const E2E_ENV = {
  PORT: '8787',
  ALLOW_DEV_CLOCK: '1',
  VOTE_NOW: '2026-12-15T12:00:00-06:00',
  ADMIN_PASSWORD: 'e2e-family-admin-password-123',
  LINK_SECRET: 'e2e-link-secret-0123456789abcdefghijklmnopqrstuvwxyz',
  SESSION_SECRET: 'e2e-session-secret-0123456789abcdefghijklmnopqrstuvwxyz',
};

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:5173',
    viewport: { width: 1280, height: 900 },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  webServer: [
    {
      command: 'npx tsx scripts/dev-server.ts',
      url: 'http://127.0.0.1:8787/health',
      reuseExistingServer: false,
      timeout: 30_000,
      env: E2E_ENV,
    },
    {
      command: 'npm run dev:web -- --host 127.0.0.1',
      url: 'http://127.0.0.1:5173',
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
