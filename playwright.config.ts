import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests/e2e',
  workers: 2,
  timeout: 45000,
  reporter: 'line',
  use: {
    baseURL: 'http://127.0.0.1:8444',
    locale: 'ru-RU',
    screenshot: 'only-on-failure',
    actionTimeout: 7000,
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
  },
})
