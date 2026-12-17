import { defineConfig } from '@playwright/test'
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:5182'
export default defineConfig({
  testDir: './tests',
  timeout: 65000,
  expect: { timeout: 10000 },
  workers: 2,
  fullyParallel: false,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL,
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    viewport: { width: 1440, height: 940 },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    reducedMotion: 'reduce',
  },
  webServer: process.env.BASE_URL
    ? undefined
    : {
        command: 'pnpm dev --port 5182 --strictPort',
        url: baseURL,
        reuseExistingServer: true,
        timeout: 100000,
      },
})
