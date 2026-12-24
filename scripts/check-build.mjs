// Checks the built site against the budgets: node scripts/check-build.mjs, after `npm run build`.
import {existsSync, readdirSync, readFileSync, statSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {BUDGET} from '../src/scene/contract.js'
import {PREVIEW, STILLS} from '../src/site/stills.js'

const DIST = 'dist', errors = []
const fail = message => errors.push(message)
const gzip = path => gzipSync(readFileSync(path), {level: 9}).length
const kb = bytes => `${Math.round(bytes / 1000)} KB`

if (!existsSync(`${DIST}/index.html`)) { console.error('dist/index.html is missing: run `npm run build` first'); process.exit(1) }
const html = readFileSync(`${DIST}/index.html`, 'utf8')
const named = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match => match[1])

// The page's own script is what the markup names. Every other script is the scene's: the gate loads it only when the scene can run.
const own = named.filter(path => path.endsWith('.js')), styles = named.filter(path => path.endsWith('.css'))
const scene = readdirSync(`${DIST}/assets`).filter(file => file.endsWith('.js') && !own.includes(`/assets/${file}`))
const pageCode = own.reduce((sum, path) => sum + gzip(DIST + path), 0), sceneCode = scene.reduce((sum, file) => sum + gzip(`${DIST}/assets/${file}`), 0)
if (!own.length) fail('index.html names no script')
if (!scene.length) fail('there is no scene code beside the page\'s own script: the scene must load apart from the page')
if (pageCode > BUDGET.pageCodeGzip) fail(`the page's own script is ${kb(pageCode)} compressed; the limit is ${kb(BUDGET.pageCodeGzip)}. Is the scene imported into it?`)
if (sceneCode > BUDGET.sceneCodeGzip) fail(`the scene code is ${kb(sceneCode)} compressed; the limit is ${kb(BUDGET.sceneCodeGzip)}`)

// What must arrive before the first still shows: the markup, its styles and the still. A window gets one still, the one for its shape.
const before = gzip(`${DIST}/index.html`) + styles.reduce((sum, path) => sum + gzip(DIST + path), 0)
let first = 0
for (const {file} of [...STILLS, PREVIEW]) {
  const path = `${DIST}/stills/${file}`
  if (!existsSync(path)) { fail(`${path} is missing: run \`npm run stills\`, then build again`); continue }
  if (!html.includes(`/stills/${file}`)) fail(`index.html does not name /stills/${file}`)
  if (file !== PREVIEW.file) first = Math.max(first, before + statSync(path).size)
}
if (first > BUDGET.firstStillBytes) fail(`the page needs ${kb(first)} before the first still shows; the limit is ${kb(BUDGET.firstStillBytes)}`)

// The Download button is a plain link to /download, which the host sends on to the latest release.
if (!/href="\/download"/.test(html)) fail('index.html has no link to /download')
const netlify = existsSync('netlify.toml') ? readFileSync('netlify.toml', 'utf8') : ''
if (!/from = "\/download"\s+to = "https:\/\/github\.com\/Recombix\/switchboard-releases\/releases\/latest"/.test(netlify)) fail('netlify.toml does not send /download to the latest release')

if (errors.length) { for (const e of errors) console.error(`FAIL ${e}`); process.exit(1) }
console.log(`build OK: scene code ${kb(sceneCode)}, the page's own script ${kb(pageCode)}, ${kb(first)} at most before the first still`)
