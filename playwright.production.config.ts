import { defineConfig } from '@playwright/test';
/** Checks the built web app. Run `npm run build:web` first. */
export default defineConfig({
  testDir: 'tests/production', timeout: 60_000, expect: { timeout: process.env.CI ? 20_000 : 5_000 }, outputDir: 'test-results-production',
  use: { baseURL: 'http://localhost:4173', channel: 'chrome' },
  webServer: { command: 'npm run preview -w @ove/web', url: 'http://localhost:4173', reuseExistingServer: true },
});
