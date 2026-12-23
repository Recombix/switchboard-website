import {defineConfig, devices} from '@playwright/test'

// The browser tests need a graphics card, so they run on a developer's Mac and not in the Netlify build.
export default defineConfig({
  testDir: 'tests/browser',
  timeout: 60000,
  fullyParallel: false,
  workers: 1,                                     // one scene at a time, so that the frame rates mean something
  reporter: 'list',
  use: {baseURL: 'http://localhost:4173', viewport: {width: 1440, height: 900}},
  webServer: {command: 'npm run build && npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: false, timeout: 120000},
  projects: [
    {name: 'chromium', use: {...devices['Desktop Chrome'], viewport: {width: 1440, height: 900}, channel: 'chromium', launchOptions: {args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']}}},
  ],
})
