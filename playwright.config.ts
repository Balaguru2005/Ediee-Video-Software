import { defineConfig } from '@playwright/test';
// Uses installed Chrome because bundled Chromium has no H.264 or AAC.
export default defineConfig({
  testDir: 'tests/e2e',
  // Build servers have fewer cores and draw without a graphics card, so everything there takes longer.
  timeout: process.env.CI ? 180_000 : 60_000,
  expect: { timeout: process.env.CI ? 20_000 : 5_000 },
  workers: process.env.CI ? 2 : 4,
  fullyParallel: true,
  globalSetup: './tests/e2e/make-fixtures.ts',
  use: { baseURL: 'http://localhost:5173', channel: 'chrome', viewport: { width: 1440, height: 900 }, permissions: ['microphone'], trace: 'retain-on-failure', launchOptions: { args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] } },
  webServer: { command: 'npm run dev:web', url: 'http://localhost:5173', reuseExistingServer: true },
});
