import { defineConfig, devices } from '@playwright/test';
import { entornoE2E } from './e2e/entorno';

const port = 4174;

export default defineConfig({
  testDir: 'e2e',
  globalSetup: './e2e/preparar.ts',
  testMatch: '**/*.test.ts',
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: `http://localhost:${port}` },
  // Chromebooks del centro: solo Chromium.
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `pnpm run build && pnpm run preview --port ${port} --strictPort`,
    port,
    reuseExistingServer: !process.env['CI'],
    timeout: 120_000,
    env: entornoE2E,
  },
});
