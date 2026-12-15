import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.pilot.ts',
  workers: 1,
  timeout: 150_000,
  expect: { timeout: 15_000 },
  reporter: 'list',
  outputDir: '../../../.artifacts/trial/browser',
  use: {
    baseURL: 'http://127.0.0.1:8082',
    channel: process.env.PW_BROWSER_CHANNEL || undefined,
    screenshot: 'only-on-failure',
  },
})
