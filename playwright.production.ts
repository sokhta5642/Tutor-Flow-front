import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests/production',
  use: {
    baseURL: 'http://127.0.0.1:8445',
    ...(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {}),
  },
})
