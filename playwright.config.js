import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.js',
  workers: 1,
  use: { channel: 'chrome', viewport: { width:1280, height:800 }, baseURL: 'http://127.0.0.1:4189' },
  webServer: { command:'npm run preview -- --host 127.0.0.1 --port 4189 --strictPort', url:'http://127.0.0.1:4189' }
})
