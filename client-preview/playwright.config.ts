import { defineConfig } from '@playwright/test'
import { fileURLToPath } from 'node:url'
export default defineConfig({
  testDir: './tests',
  workers: 2,
  retries: 0,
  use: { baseURL: 'http://127.0.0.1:4389', viewport: { width: 1440, height: 900 } },
  webServer: {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    command:
      'corepack pnpm exec wrangler dev --local --ip 127.0.0.1 --config client-preview/wrangler.jsonc --port 4389 --persist-to .wrangler/qa-acme',
    url: 'http://127.0.0.1:4389',
    timeout: 30000,
    reuseExistingServer: false,
  },
  outputDir: '../test-results/client-preview',
})
