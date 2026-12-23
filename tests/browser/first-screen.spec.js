import {expect, test} from '@playwright/test'

/** Opens the page and collects what the console says. */
async function open(page, path = '/') {
  const said = []
  page.on('console', m => { if (['error', 'warning'].includes(m.type())) said.push(`${m.type()}: ${m.text()}`) })
  page.on('pageerror', e => said.push(`page error: ${e.message}`))
  await page.goto(path)
  return said
}
const live = page => page.waitForFunction(() => window.__exchange && document.getElementById('scene').classList.contains('on'), null, {timeout: 10000})

test('the live scene starts, with no error or warning in the console', async ({page}) => {
  const said = await open(page)
  await live(page)
  await expect(page.locator('#scene')).toBeVisible()
  const first = await page.evaluate(() => ({triangles: window.__exchange.stage.triangles, plugged: window.__exchange.plugged, gpu: (() => { const gl = window.__exchange.stage.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'unknown' })()}))
  console.log('graphics:', first.gpu, '| triangles in a frame:', first.triangles)
  expect(first.triangles).toBeGreaterThan(100000)
  await page.waitForTimeout(4000)
  expect(await page.evaluate(() => window.__exchange.plugged), 'the robot plugs cords in without the visitor').toBeGreaterThan(first.plugged)
  await expect(page.locator('#pause')).toBeVisible()
  await expect(page.locator('#seat')).toBeVisible()
  expect(said.filter(line => !line.includes('/stills/'))).toEqual([])           // the stills come in a later commit
})

/** Where a line is in the window. */
const where = (page, id) => page.evaluate(id => {
  const x = window.__exchange, v = x.stage.camera.position.clone().set(...x.board.lines.get(id).p).project(x.stage.camera), r = document.getElementById('scene').getBoundingClientRect()
  return {x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height}
}, id)

/** Puts the pointer on a line. The view shifts with the pointer, so it follows the line until both are still. */
async function pointAt(page, id) {
  let p = await where(page, id)
  for (let i = 0; i < 12; i++) {
    await page.mouse.move(p.x, p.y)
    await page.waitForTimeout(300)
    const q = await where(page, id), moved = Math.hypot(q.x - p.x, q.y - p.y)
    p = q
    if (moved < 1.5) break
  }
  await page.mouse.move(p.x, p.y)
  return p
}

const isFree = (page, id) => page.evaluate(id => { const line = window.__exchange.board.lines.get(id); return !line.cord && !line.reservedBy }, id)

/**
 * Puts the pointer on a free line above the bottom row, from a different part of the bay for each n from 0 to 4.
 * The robot takes free lines too, so the choice is made again when the line is gone before the pointer is there.
 */
async function pointAtFreeLine(page, n) {
  for (let tries = 0; tries < 8; tries++) {
    const id = await page.evaluate(n => { const x = window.__exchange, free = x.board.free('AGENTS').filter(id => x.board.lines.get(id).row > 0); return free[Math.floor((free.length - 1) * n / 4)] }, n)
    const p = await pointAt(page, id)
    if (await isFree(page, id)) return {id, p}
  }
  throw new Error('no line stayed free for long enough')
}

test('a click on a free line of the AGENTS bay puts a cord in it, inside the time limits', async ({page}) => {
  const said = await open(page)
  await live(page)
  const times = []
  for (let n = 0; n < 5; n++) {
    const {id, p} = await pointAtFreeLine(page, n)
    await expect(page.locator('#scene')).toHaveCSS('cursor', 'pointer')
    await page.evaluate(id => {
      const x = window.__exchange, line = x.board.lines.get(id), arm = x.robot.arms[line.p[0] < 0 ? 0 : 1], probe = x.probe = {id}
      document.getElementById('scene').addEventListener('click', () => {
        const t0 = performance.now()
        setTimeout(() => { probe.turned = arm.job?.line === id || arm.waiting === id || line.cord !== null }, 100)
        const poll = () => { if (line.cord) probe.plugged = performance.now() - t0; else requestAnimationFrame(poll) }
        poll()
      }, {once: true, capture: true})
    }, id)
    await page.mouse.click(p.x, p.y)
    await page.waitForFunction(() => window.__exchange.probe.plugged !== undefined, null, {timeout: 5000})
    const probe = await page.evaluate(() => window.__exchange.probe)
    expect(probe.turned, `the robot is on its way to ${id} within 0.1 seconds`).toBe(true)
    expect(probe.plugged, `the cord is in ${id} within 2 seconds`).toBeLessThanOrEqual(2000)
    times.push(Math.round(probe.plugged))
  }
  console.log('click to plug, in ms:', times.join(', '))
  expect(said.filter(line => !line.includes('/stills/'))).toEqual([])
})

test('a line of a side bay does not take a click', async ({page}) => {
  await open(page)
  await live(page)
  const id = await page.evaluate(() => window.__exchange.board.free('PROJECTS').find(id => window.__exchange.board.lines.get(id).row > 1))
  const p = await pointAt(page, id)
  await expect(page.locator('#scene')).not.toHaveCSS('cursor', 'pointer')
  await page.mouse.click(p.x, p.y)
  await page.waitForTimeout(2500)
  expect(await page.evaluate(id => { const x = window.__exchange, line = x.board.lines.get(id); return {cord: line.cord, reservedBy: line.reservedBy, wanted: x.robot.arms.some(a => a.job?.line === id || a.waiting === id)} }, id)).toEqual({cord: null, reservedBy: null, wanted: false})
})

test('the keyboard reaches the lines, moves between them and plugs a cord in', async ({page}) => {
  const said = await open(page)
  await live(page)
  const focused = () => page.evaluate(() => document.activeElement?.dataset?.line ?? document.activeElement?.id ?? '')
  await page.keyboard.press('Tab')
  expect(await focused(), 'Tab goes to a line first, after the headline').toBe('AGENTS-45')
  await page.keyboard.press('ArrowRight')
  expect(await focused()).toBe('AGENTS-46')
  await page.keyboard.press('ArrowDown')
  expect(await focused()).toBe('AGENTS-35')
  await page.keyboard.press('End')
  expect(await focused()).toBe('AGENTS-44')
  await page.keyboard.press('Home')
  expect(await focused()).toBe('AGENTS-34')
  // the focused line has its label over its socket
  await page.waitForTimeout(400)
  let id = await focused()
  const [box, socket] = [await page.locator(`#lines button[data-line="${id}"]`).boundingBox(), await where(page, id)]
  expect(Math.abs(box.x + box.width / 2 - socket.x), 'the label is over the socket').toBeLessThan(4)
  expect(socket.y - (box.y + box.height), 'the label is above the socket').toBeGreaterThan(0)
  // go to a free line. The robot takes free lines too, so the last look is just before the key.
  for (let i = 0; i < 11 && !(await isFree(page, id)); i++) { await page.keyboard.press('ArrowRight'); id = await focused() }
  const button = page.locator(`#lines button[data-line="${id}"]`), n = Number(id.slice(-2))
  await expect(button).toHaveText(`Line ${n}, free`)
  const t0 = Date.now()
  await page.keyboard.press('Enter')
  await page.waitForFunction(id => window.__exchange.board.lines.get(id).cord, id, {timeout: 3000})
  expect(Date.now() - t0, 'the cord is in the line within 2 seconds').toBeLessThanOrEqual(2000)
  await expect(page.locator('#said')).toHaveText(new RegExp(`^(Claude Code|Codex|OpenCode) started .+ on line ${n}$`))
  expect(await focused(), 'the focus stays on the line').toBe(id)
  await expect(button).toHaveText(`Line ${n}, in use`)
  await expect(button).toHaveAttribute('aria-disabled', 'true')
  await page.keyboard.press('Enter')
  await expect(page.locator('#said')).toHaveText(`Line ${n} is in use`)
  await page.keyboard.press('Tab')
  expect(await focused(), 'the next Tab leaves the lines').toBe('pause')
  expect(said.filter(line => !line.includes('/stills/'))).toEqual([])
})

test('the page says only the plugs that the visitor asked for', async ({page}) => {
  await open(page)
  await live(page)
  const before = await page.evaluate(() => window.__exchange.plugged)
  await page.waitForFunction(n => window.__exchange.plugged >= n + 2, before, {timeout: 8000})
  await expect(page.locator('#said')).toHaveText('')
})
