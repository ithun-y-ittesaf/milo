import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:1420' },
  // WebKit is what Tauri uses on macOS.
  projects: [{ name: 'webkit', use: devices['Desktop Safari'] }],
  webServer: { command: 'npm run dev', url: 'http://localhost:1420', reuseExistingServer: !process.env.CI },
});
