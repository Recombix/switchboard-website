// Lighthouse's accessibility check on the built site: node scripts/lighthouse.mjs, after `npm run build`.
// `npm run test:browser` runs it after the browser tests. It needs a graphics card, as they do.
// It looks at the page three times: as a phone gets it, with the still; as a desktop gets it, with the live scene;
// and in a wide window, where the side bays are open and each bay has its own grid of lines for the keyboard.
import {existsSync} from 'node:fs'
import {chromium} from '@playwright/test'
import lighthouse from 'lighthouse'
import desktop from 'lighthouse/core/config/desktop-config.js'
import {preview} from 'vite'

const PORT = 4179, DEBUG = 9339, LIMIT = 95
const wide = {...desktop, settings: {...desktop.settings, screenEmulation: {...desktop.settings.screenEmulation, width: 1728, height: 1000}}}
if (!existsSync('dist/index.html')) { console.error('dist/index.html is missing: run `npm run build` first'); process.exit(1) }

const server = await preview({preview: {port: PORT, strictPort: true}, logLevel: 'silent'})
const browser = await chromium.launch({channel: 'chromium', args: [`--remote-debugging-port=${DEBUG}`, '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']})
let failed = false
try {
  for (const [name, config] of [['a phone, with the still', undefined], ['a desktop, with the live scene', desktop], ['a wide desktop, with the side bays open', wide]]) {
    const {lhr} = await lighthouse(`http://localhost:${PORT}/`, {port: DEBUG, onlyCategories: ['accessibility'], logLevel: 'error'}, config)
    if (lhr.runtimeError) throw new Error(`Lighthouse could not look at the page: ${lhr.runtimeError.message}`)
    const score = Math.round(lhr.categories.accessibility.score * 100)
    const faults = lhr.categories.accessibility.auditRefs.map(ref => lhr.audits[ref.id]).filter(audit => audit.score !== null && audit.score < 1)
    console.log(`${name}: accessibility ${score}${score < LIMIT ? ` - UNDER the limit of ${LIMIT}` : ''}`)
    for (const audit of faults) console.log(`  ${audit.id}: ${audit.title}`)
    failed ||= score < LIMIT
  }
} finally {
  await browser.close(); await new Promise(done => server.httpServer.close(done))
}
if (failed) process.exit(1)
console.log('lighthouse OK')
