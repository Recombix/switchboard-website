import {defineConfig, devices} from '@playwright/test'

// The browser tests need a graphics card, so they run on a developer's Mac and not in the Netlify build.
const GPU = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']

export default defineConfig({
  testDir: 'tests/browser',
  timeout: 60000,
  fullyParallel: false,
  workers: 1,                                     // one scene at a time, so that the frame rates mean something
  reporter: 'list',
  use: {baseURL: 'http://localhost:4173', viewport: {width: 1440, height: 900}},
  webServer: {command: 'npm run build && npx vite preview --port 4173 --strictPort', url: 'http://localhost:4173', reuseExistingServer: false, timeout: 120000},
  projects: [
    {name: 'chromium', testIgnore: /(speed|no-3d)\.spec/, use: {...devices['Desktop Chrome'], viewport: {width: 1440, height: 900}, channel: 'chromium', launchOptions: {args: GPU}}},
    // The same tests in the two other browser engines. WebKit has a sharp screen, as a Mac with Safari has.
    {name: 'webkit', testIgnore: /(speed|no-3d)\.spec/, use: {...devices['Desktop Safari'], viewport: {width: 1440, height: 900}}},
    // Firefox prints 32 warnings for a 3D context and then no more, and the library uses them up at the start. The limit is
    // raised, so that a warning from the page's own drawing reaches the tests (see tests/browser/browsers.js).
    {name: 'firefox', testIgnore: /(speed|no-3d)\.spec/, use: {...devices['Desktop Firefox'], viewport: {width: 1440, height: 900}, launchOptions: {firefoxUserPrefs: {'webgl.max-warnings-per-context': 1000}}}},
    // The frame rate, with the browser's limit of one frame for each refresh of the screen taken away, so that the number
    // shows how much time is left over. The window is this project's MacBook Pro screen at its default setting.
    {name: 'speed', testMatch: /speed\.spec/, use: {...devices['Desktop Chrome'], viewport: {width: 1728, height: 1117}, deviceScaleFactor: 2, channel: 'chromium', launchOptions: {args: [...GPU, '--disable-gpu-vsync', '--disable-frame-rate-limit']}}},
    // a browser with no 3D at all
    {name: 'no-3d', testMatch: /no-3d\.spec/, use: {...devices['Desktop Chrome'], viewport: {width: 1440, height: 900}, channel: 'chromium', launchOptions: {args: ['--disable-3d-apis']}}},
  ],
})
