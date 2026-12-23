// Takes the stills of the first screen, and the picture for link previews, from the built site.
// `npm run stills` builds the site first. The output is committed; build the site again after it.
import {mkdirSync, writeFileSync} from 'node:fs'
import {chromium} from '@playwright/test'
import {preview} from 'vite'
import {BUDGET} from '../src/scene/contract.js'

const OUT = 'public/stills'
const STILLS = [
  {file: 'first-wide.webp', width: 2880, height: 1800, type: 'image/webp', quality: .8},
  {file: 'first-tall.webp', width: 1170, height: 2532, type: 'image/webp', quality: .8},
  {file: 'og.jpg', width: 1200, height: 630, type: 'image/jpeg', quality: .85},
]

const server = await preview({preview: {port: 4178, strictPort: true}, logLevel: 'silent'})
const browser = await chromium.launch({channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']})
let failed = false
try {
  mkdirSync(OUT, {recursive: true})
  for (const {file, width, height, type, quality} of STILLS) {
    // the scene is drawn at twice the still's size, and the still makes each of its pixels from four
    const page = await browser.newPage({viewport: {width, height}, deviceScaleFactor: 2})
    page.on('console', message => { if (['error', 'warning'].includes(message.type()) && !message.text().includes('/stills/')) console.log(`  ${message.type()}: ${message.text()}`) })
    await page.goto('http://localhost:4178/?still=1')
    await page.waitForFunction(() => window.__exchange, null, {timeout: 60000})
    const url = await page.evaluate(([type, quality, width, height]) => window.__exchange.snapshot(type, quality, width, height), [type, quality, width, height])
    if (!url.startsWith(`data:${type}`)) throw new Error(`${file}: the browser cannot write ${type}`)
    const bytes = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64')
    writeFileSync(`${OUT}/${file}`, bytes)
    const over = bytes.length > BUDGET.firstStillBytes
    console.log(`${file}: ${width} x ${height}, ${Math.round(bytes.length / 1000)} KB${over ? ` - OVER the ${BUDGET.firstStillBytes / 1000} KB limit` : ''}`)
    failed ||= over
    await page.close()
  }
} finally {
  await browser.close(); await new Promise(done => server.httpServer.close(done))
}
if (failed) process.exit(1)
console.log('stills OK')
