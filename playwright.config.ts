import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: true,
  // Use the locally installed Chrome, so no browser download is needed
  use: { actionTimeout: 5000, baseURL: 'http://localhost:5199', channel: 'chrome', viewport: { width: 1440, height: 900 } },
  webServer: { command: 'npx vite --port 5199 --strictPort', url: 'http://localhost:5199/e2e/harness.html', reuseExistingServer: true },
})
