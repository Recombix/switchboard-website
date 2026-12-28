// Every case in which the visitor gets the still and not the live scene, and the way between the two.
import {expect, test} from '@playwright/test'
import {browserOf, ours} from './browsers.js'

/** Opens the page and collects the console's errors and warnings, and the addresses that the page asks for. */
async function open(page, path = '/') {
  const said = [], asked = []
  page.on('console', m => { if (['error', 'warning'].includes(m.type()) && ours(m.text(), browserOf(page))) said.push(`${m.type()}: ${m.text()}`) })
  page.on('pageerror', e => said.push(`page error: ${e.message}`))
  page.on('request', r => asked.push(new URL(r.url()).pathname))
  await page.goto(path)
  return {said, asked}
}
const live = page => page.waitForFunction(() => window.__exchange && document.getElementById('scene').classList.contains('on'), null, {timeout: 10000})
const sceneCode = asked => asked.filter(path => /\/assets\/main-.*\.js$/.test(path) || path.startsWith('/models/'))

/** The still is what the visitor sees, and the scene's own controls are not on the page. */
async function expectStill(page) {
  await expect(page.locator('#still img')).toBeVisible()
  expect(await page.locator('#still img').evaluate(img => img.complete && img.naturalWidth > 0), 'the still has loaded').toBe(true)
  await expect(page.locator('#scene')).not.toHaveClass(/on/)
  for (const id of ['#pause', '#seat', '#lines']) await expect(page.locator(id)).toBeHidden()
  await expect(page.locator('h1')).toHaveText('Every agent on its own line.')
  await expect(page.locator('#download')).toHaveAttribute('href', '/download')
}

test.describe('a visitor who asked for reduced motion', () => {
  test.use({reducedMotion: 'reduce'})
  test('gets the still and a Play button, and Play starts the live scene', async ({page}) => {
    const {said, asked} = await open(page)
    await page.waitForLoadState('networkidle')
    await expectStill(page)
    expect(sceneCode(asked), 'nothing of the scene is loaded before Play').toEqual([])
    await expect(page.locator('#play')).toBeVisible()
    await page.click('#play')
    await live(page)
    await expect(page.locator('#play')).toBeHidden()
    await expect(page.locator('#pause')).toBeVisible()
    expect(said).toEqual([])
  })
})

test.describe('a window under 900 pixels wide', () => {
  test.use({viewport: {width: 800, height: 900}})
  test('gets the still, and loads no scene code and no model', async ({page}) => {
    const {said, asked} = await open(page)
    await page.waitForLoadState('networkidle')
    await expectStill(page)
    await expect(page.locator('#play')).toBeHidden()
    expect(sceneCode(asked)).toEqual([])
    expect(asked.filter(path => path.startsWith('/stills/')), 'it gets one still, the one for its shape').toEqual(['/stills/first-square.webp'])
    expect(said).toEqual([])
  })
})

// one still for each range of window shapes: a phone, a phone with the browser's bars, a tablet each way, two laptops and a very wide screen
for (const [width, height, still] of [
  [393, 852, 'first-phone.webp'], [390, 664, 'first-tall.webp'], [768, 954, 'first-square.webp'], [1024, 704, 'first-wide.webp'],
  [1100, 850, 'first-landscape.webp'], [1440, 790, 'first-wide.webp'], [2560, 900, 'first-wide.webp'],
]) test.describe(`a window of ${width} by ${height}`, () => {
  test.use({viewport: {width, height}, reducedMotion: 'reduce'})        // reduced motion, so that the still stays on the screen
  test(`gets ${still}, and no other still`, async ({page}) => {
    const {asked} = await open(page)
    await page.waitForLoadState('networkidle')
    await expectStill(page)
    expect(asked.filter(path => path.startsWith('/stills/'))).toEqual([`/stills/${still}`])
    const shown = await page.locator('#still img').evaluate(img => ({fit: getComputedStyle(img).objectFit, at: getComputedStyle(img).objectPosition, box: [img.clientWidth, img.clientHeight]}))
    expect(shown, 'it covers the first screen and is held at the top').toEqual({fit: 'cover', at: expect.stringMatching(/^50% 0(px|%)$/), box: [width, height]})
  })
})

test.describe('a browser with JavaScript off', () => {
  test.use({javaScriptEnabled: false})
  test('gets the still, the headline and the Download link', async ({page}) => {
    await page.goto('/')
    await expect(page.locator('#still img')).toBeVisible()
    await expect(page.locator('h1')).toHaveText('Every agent on its own line.')
    await expect(page.locator('#download')).toHaveAttribute('href', '/download')
    for (const id of ['#play', '#pause', '#seat', '#lines']) await expect(page.locator(id)).toBeHidden()
  })
})

test('the still comes first: the scene\'s code and models are asked for when the still has arrived', async ({page}) => {
  // the still arrives late here, so that a scene that does not wait for it would be asked for long before
  const at = {}
  await page.route('**/stills/**', async route => { await new Promise(done => setTimeout(done, 800)); at.still = Date.now(); await route.continue() })
  page.on('request', r => { const path = new URL(r.url()).pathname; if (/\/assets\/main-.*\.js$/.test(path) || path.startsWith('/models/')) at.scene ??= Date.now() })
  const {asked} = await open(page)
  await live(page)
  expect(asked.filter(path => path.startsWith('/stills/'))).toEqual(['/stills/first-wide.webp'])
  expect(sceneCode(asked).length).toBeGreaterThan(3)
  expect(at.scene, 'the first address of the scene is asked for after the still').toBeGreaterThanOrEqual(at.still)
})

test('a model that does not load leaves the still', async ({page}) => {
  await page.route('**/models/robot.glb.gz', route => route.fulfill({status: 404, body: 'not found'}))
  const {said} = await open(page)
  await page.waitForFunction(() => document.getElementById('scene').hidden, null, {timeout: 10000})
  await expectStill(page)
  expect(await page.evaluate(() => window.__exchange)).toBeUndefined()
  expect(said.some(line => line.includes('The live scene did not start')), 'the console says why').toBe(true)
})

test('a load that takes more than 10 seconds leaves the still', async ({page}) => {
  await page.route('**/models/board.glb.gz', () => {})                 // it never answers
  const {said} = await open(page)
  await page.waitForTimeout(9000)
  await expect(page.locator('#scene')).not.toHaveClass(/on/)
  await page.waitForFunction(() => document.getElementById('scene').hidden, null, {timeout: 3000})
  await expectStill(page)
  expect(said.some(line => line.includes('took too long')), 'the console says why').toBe(true)
})

test('Pause stops the scene and Play starts it again', async ({page}) => {
  const {said} = await open(page)
  await live(page)
  await page.click('#pause')
  const frames = await page.evaluate(() => window.__exchange.stage.frames)
  await expect(page.locator('#play')).toBeVisible()
  for (const id of ['#pause', '#seat', '#lines']) await expect(page.locator(id)).toBeHidden()
  await expect(page.locator('#scene')).toHaveClass(/on/)                // its last frame stays
  await page.waitForTimeout(600)
  expect(await page.evaluate(() => window.__exchange.stage.frames), 'no frame is drawn while it is paused').toBe(frames)
  await page.click('#play')
  await expect(page.locator('#pause')).toBeVisible()
  await page.waitForFunction(n => window.__exchange.stage.frames > n + 10, frames, {timeout: 3000})
  expect(said).toEqual([])
})

test('the still returns when the browser takes the 3D context away, and the scene starts again when it comes back', async ({page}) => {
  await open(page)
  await live(page)
  await page.evaluate(() => { window.__lose = window.__exchange.stage.renderer.getContext().getExtension('WEBGL_lose_context'); window.__lose.loseContext() })
  await page.waitForFunction(() => document.getElementById('scene').hidden, null, {timeout: 3000})
  await expectStill(page)
  await page.evaluate(() => window.__lose.restoreContext())
  await live(page)
  await expect(page.locator('#pause')).toBeVisible()
  const frames = await page.evaluate(() => window.__exchange.stage.frames)
  await page.waitForFunction(n => window.__exchange.stage.frames > n + 10, frames, {timeout: 3000})
})

test('Sit at the board moves the camera in, and Step back moves it out', async ({page}) => {
  await open(page)
  await live(page)
  const z = () => page.evaluate(() => window.__exchange.stage.camera.position.z)
  const far = await z()
  await page.click('#seat')
  await expect(page.locator('#seat')).toHaveText('Step back')
  await page.waitForFunction(far => window.__exchange.stage.camera.position.z < far - 5, far, {timeout: 5000})
  await page.click('#seat')
  await expect(page.locator('#seat')).toHaveText('Sit at the board')
  await page.waitForFunction(far => window.__exchange.stage.camera.position.z > far - .5, far, {timeout: 5000})
})

test.describe('a visitor who asked for reduced motion, when the first Play fails', () => {
  test.use({reducedMotion: 'reduce'})
  test('keeps the Play button, and the second Play starts the scene', async ({page}) => {
    let fail = true
    await page.route('**/models/robot.glb.gz', route => fail ? route.fulfill({status: 404, body: 'not found'}) : route.continue())
    const {said} = await open(page)
    await page.click('#play')
    await expect.poll(() => said.some(line => line.includes('The live scene did not start')), {timeout: 10000}).toBe(true)
    await expectStill(page)
    await expect(page.locator('#play')).toBeVisible()
    fail = false
    await page.click('#play')
    await live(page)
    await expect(page.locator('#pause')).toBeVisible()
  })
})

test('a scene that was paused when the browser took the 3D context away comes back paused', async ({page}) => {
  await open(page)
  await live(page)
  await page.click('#pause')
  await page.evaluate(() => { window.__lose = window.__exchange.stage.renderer.getContext().getExtension('WEBGL_lose_context'); window.__lose.loseContext() })
  await page.waitForFunction(() => document.getElementById('scene').hidden, null, {timeout: 3000})
  await page.evaluate(() => window.__lose.restoreContext())
  await live(page)
  await expect(page.locator('#play')).toBeVisible()
  await expect(page.locator('#pause')).toBeHidden()
  const frames = await page.evaluate(() => window.__exchange.stage.frames)
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => window.__exchange.stage.frames), 'it does not run until the visitor presses Play').toBe(frames)
  await page.click('#play')
  await page.waitForFunction(n => window.__exchange.stage.frames > n + 10, frames, {timeout: 3000})
})
