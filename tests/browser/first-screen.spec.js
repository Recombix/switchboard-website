import {expect, test} from '@playwright/test'
import {browserOf, nextControl, ours} from './browsers.js'

/** Opens the page and collects what the console says. */
async function open(page, path = '/') {
  const said = []
  page.on('console', m => { if (['error', 'warning'].includes(m.type()) && ours(m.text(), browserOf(page))) said.push(`${m.type()}: ${m.text()}`) })
  page.on('pageerror', e => said.push(`page error: ${e.message}`))
  await page.goto(path)
  return said
}
const live = page => page.waitForFunction(() => window.__exchange && document.getElementById('scene').classList.contains('on'), null, {timeout: 10000})

test('the live scene starts, with no error or warning in the console', async ({page, browserName}) => {
  const said = await open(page)
  await live(page)
  await expect(page.locator('#scene')).toBeVisible()
  // Firefox gives the card's name with the plain question, and has a warning for the extension that the others need
  const first = await page.evaluate(plain => ({triangles: window.__exchange.stage.triangles, plugged: window.__exchange.plugged, gpu: (() => { const gl = window.__exchange.stage.renderer.getContext(), x = plain ? null : gl.getExtension('WEBGL_debug_renderer_info'); return plain ? gl.getParameter(gl.RENDERER) : x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'unknown' })()}), browserName === 'firefox')
  console.log('graphics:', first.gpu, '| triangles in a frame:', first.triangles)
  expect(first.triangles).toBeGreaterThan(100000)
  await page.waitForTimeout(5000)                                  // the stage judges the frame rate for the first time after 3.5 seconds
  expect(await page.evaluate(() => window.__exchange.plugged), 'the robot plugs cords in without the visitor').toBeGreaterThan(first.plugged)
  expect(await page.evaluate(() => window.__exchange.stage.quality), 'the frame rate is high enough for full quality').toBe(0)
  await expect(page.locator('#pause')).toBeVisible()
  await expect(page.locator('#seat')).toBeVisible()
  expect(said).toEqual([])
})

// A first visit has no saved shaders, so each program costs the visitor time. The library makes a different program for the
// screen than for a picture that the effects read, and the scene is drawn into such a picture.
test('each program of the scene is made once: none is made for the screen and then again for the effects', async ({page}) => {
  await open(page)
  await live(page)
  await page.waitForTimeout(1000)
  const programs = await page.evaluate(() => {
    const renderer = window.__exchange.stage.renderer, gl = renderer.getContext()
    return renderer.info.programs.map(p => {
      const source = (gl.getAttachedShaders(p.program) ?? []).map(shader => gl.getShaderSource(shader)).join('\n')
      return {name: p.name || p.type, lit: /#define STANDARD\b/.test(source), toned: /#define TONE_MAPPING\b/.test(source)}
    })
  })
  console.log('programs:', programs.length, '| for the lit materials:', programs.filter(p => p.lit).length)
  expect(programs.filter(p => p.lit).length, 'the scene has programs for its lit materials').toBeGreaterThan(10)
  expect(programs.filter(p => p.lit && p.toned).map(p => p.name), 'a program with the screen\'s tone curve is never used: only the last effect draws to the screen').toEqual([])
  expect(programs.length, 'all the programs of the scene and its effects').toBeLessThan(45)
})

/** Where a line is in the window. */
const where = (page, id) => page.evaluate(id => {
  const x = window.__exchange, v = x.stage.camera.position.clone().set(...x.board.lines.get(id).p).project(x.stage.camera), r = document.getElementById('scene').getBoundingClientRect()
  return {x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height}
}, id)

/** Puts the pointer on a line. */
async function pointAt(page, id) {
  const p = await where(page, id)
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
  const times = [], turns = []
  for (let n = 0; n < 5; n++) {
    const {id, p} = await pointAtFreeLine(page, n)
    await expect(page.locator('#scene'), 'the pointer keeps its arrow over a free line').toHaveCSS('cursor', 'auto')
    // The times are taken inside the page, from the click itself. The turn is the robot's head: the moment at which it
    // has gone a quarter of the way from where it looked to the clicked line.
    await page.evaluate(id => {
      const x = window.__exchange, line = x.board.lines.get(id), arm = x.robot.arms[line.p[0] < 0 ? 0 : 1], probe = x.probe = {id}
      const way = () => Math.max(-.6, Math.min(.6, -line.p[0] * .34)) - x.robot.pose().twist
      document.getElementById('scene').addEventListener('click', () => {
        const t0 = performance.now(), from = x.robot.pose().head.yaw
        probe.gap = Math.abs(way() - from)
        probe.push = arm.job && arm.phase === 3 ? (.2 - arm.t) * 1000 : 0        // the robot finishes a push first: the one exception
        const poll = () => {
          const now = performance.now() - t0
          if (probe.turned === undefined && (x.robot.pose().head.yaw - from) / (way() - from) >= .25) probe.turned = now
          if (line.cord) probe.plugged = now; else requestAnimationFrame(poll)
        }
        poll()
      }, {once: true, capture: true})
    }, id)
    await page.mouse.click(p.x, p.y)
    await page.waitForFunction(() => window.__exchange.probe.plugged !== undefined, null, {timeout: 5000})
    const probe = await page.evaluate(() => window.__exchange.probe)
    expect(probe.plugged, `the cord is in ${id} within 2 seconds`).toBeLessThanOrEqual(2000)
    times.push(Math.round(probe.plugged))
    if (probe.gap < .08) continue                                              // the head looked at this line already
    expect(probe.turned, `the robot's head turns to ${id}`).toBeDefined()
    expect(probe.turned - probe.push, `the robot turns to ${id} within 0.1 seconds`).toBeLessThanOrEqual(100)
    turns.push(Math.round(probe.turned - probe.push))
  }
  console.log('click to plug, in ms:', times.join(', '), '| click to a quarter of the head\'s turn, in ms:', turns.join(', '))
  expect(turns.length, 'the head had to turn for most of the clicks').toBeGreaterThanOrEqual(3)
  expect(said).toEqual([])
})

test('the view stays still when the pointer moves', async ({page}) => {
  await open(page)
  await live(page)
  const camera = () => page.evaluate(() => { const c = window.__exchange.stage.camera; return [...c.position.toArray(), ...c.quaternion.toArray()] })
  await page.mouse.move(720, 450)
  await page.waitForTimeout(400)
  const before = await camera()
  for (const [x, y] of [[20, 20], [1420, 880], [1420, 20], [20, 880]]) {
    await page.mouse.move(x, y, {steps: 8})
    await page.waitForTimeout(700)                                      // some dozens of frames
    expect(await camera(), `the camera with the pointer at ${x}, ${y}`).toEqual(before)
  }
})

test('a line of a side bay does not take a click', async ({page}) => {
  await open(page)
  await live(page)
  const id = await page.evaluate(() => window.__exchange.board.free('PROJECTS').find(id => window.__exchange.board.lines.get(id).row > 1))
  const p = await pointAt(page, id)
  await expect(page.locator('#scene')).toHaveCSS('cursor', 'auto')
  await page.mouse.click(p.x, p.y)
  await page.waitForTimeout(2500)
  expect(await page.evaluate(id => { const x = window.__exchange, line = x.board.lines.get(id); return {cord: line.cord, reservedBy: line.reservedBy, wanted: x.robot.arms.some(a => a.job?.line === id || a.waiting === id)} }, id)).toEqual({cord: null, reservedBy: null, wanted: false})
})

test('the keyboard reaches the lines, moves between them and plugs a cord in', async ({page, browserName}) => {
  const said = await open(page)
  await live(page)
  const focused = () => page.evaluate(() => document.activeElement?.dataset?.line ?? document.activeElement?.id ?? '')
  await expect(page.locator('#keys')).toBeHidden()
  await page.keyboard.press('Tab')
  const first = await page.evaluate(() => ({line: document.activeElement?.dataset?.line, taken: document.activeElement?.getAttribute('aria-disabled'), described: document.activeElement?.closest('[role=grid]')?.getAttribute('aria-describedby'), grid: document.activeElement?.closest('[role=grid]')?.getAttribute('aria-label')}))
  expect(first.line, 'Tab goes to a line first, after the headline').toMatch(/^AGENTS-\d\d$/)
  expect(first.taken, 'and that line is free').toBe('false')
  await expect(page.locator('#keys'), 'the page says what the keys do while a line has the focus').toBeVisible()
  await expect(page.locator('#keys')).toHaveText('Arrow keys move along the lines. Enter plugs a cord in.')
  expect(first.described, 'and a screen reader hears it with the grid').toBe('keys')
  expect(first.grid).toBe('Lines of the AGENTS bay')
  await expect(page.getByRole('grid'), 'this window cuts the side bays, so they have no grid').toHaveCount(1)
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Home')
  expect(await focused(), 'the top row, at its left end').toBe('AGENTS-45')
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
  await page.keyboard.press(nextControl(browserName))
  expect(await focused(), 'the next Tab leaves the lines').toBe('pause')
  await expect(page.locator('#keys')).toBeHidden()
  // Pause and Play take each other's place, and the keyboard keeps its place with them
  await page.keyboard.press('Enter')
  await expect(page.locator('#play')).toBeVisible()
  expect(await focused(), 'the focus goes from Pause to Play').toBe('play')
  await page.keyboard.press('Enter')
  await expect(page.locator('#pause')).toBeVisible()
  expect(await focused(), 'and from Play back to Pause').toBe('pause')
  expect(said).toEqual([])
})

test('the page says only the plugs that the visitor asked for', async ({page}) => {
  await open(page)
  await live(page)
  const before = await page.evaluate(() => window.__exchange.plugged)
  await page.waitForFunction(n => window.__exchange.plugged >= n + 2, before, {timeout: 8000})
  await expect(page.locator('#said')).toHaveText('')
})

test('the page says both plugs when a second line is asked for while the first is pushed in', async ({page}) => {
  await open(page)
  await live(page)
  // wait for the right arm to carry a cord, ask for a line, and ask for another one at the moment the push starts
  const asked = await page.evaluate(() => new Promise(done => {
    const x = window.__exchange, arm = x.robot.arms[1], said = document.getElementById('said'), heard = []
    new MutationObserver(() => { if (said.textContent) heard.push(said.textContent) }).observe(said, {childList: true, characterData: true, subtree: true})
    const free = () => x.board.free('AGENTS').filter(id => x.board.lines.get(id).p[0] > 0)
    let first, second
    const frame = () => {
      if (!first && arm.job && arm.phase === 2) { first = free().at(-1); x.robot.send(first) }
      else if (first && !second && arm.job?.line === first && arm.phase === 3) { second = free().at(-1); x.robot.send(second) }
      else if (second && x.board.lines.get(second).cord) return setTimeout(() => done({first, second, heard}), 300)
      requestAnimationFrame(frame)
    }
    frame()
  }))
  const line = id => Number(id.slice(-2))
  expect(asked.heard.map(text => Number(text.match(/on line (\d+)$/)[1]))).toEqual([line(asked.first), line(asked.second)])
})

test('a page that loads in a tab that is not in view starts when the tab is shown, and stops when it is hidden', async ({page}) => {
  await page.addInitScript(() => {
    let hidden = true
    Object.defineProperty(Document.prototype, 'hidden', {configurable: true, get: () => hidden})
    Object.defineProperty(Document.prototype, 'visibilityState', {configurable: true, get: () => hidden ? 'hidden' : 'visible'})
    window.__tab = show => { hidden = !show; document.dispatchEvent(new Event('visibilitychange')) }
  })
  const said = await open(page)
  await live(page)
  const frames = () => page.evaluate(() => window.__exchange.stage.frames)
  await page.waitForTimeout(500)
  expect(await frames(), 'no frame runs while the tab is not in view').toBe(0)
  await page.evaluate(() => window.__tab(true))
  await page.waitForFunction(() => window.__exchange.stage.frames > 20, null, {timeout: 3000})
  // and the scene takes clicks: the robot works
  const plugged = await page.evaluate(() => window.__exchange.plugged)
  await page.waitForFunction(n => window.__exchange.plugged > n, plugged, {timeout: 5000})
  await page.evaluate(() => window.__tab(false))
  const then = await frames()
  await page.waitForTimeout(400)
  expect(await frames(), 'the loop stops when the tab is hidden').toBe(then)
  // a visitor who paused keeps the pause when the tab comes back
  await page.evaluate(() => window.__tab(true))
  await page.waitForFunction(n => window.__exchange.stage.frames > n + 5, then, {timeout: 3000})
  await page.click('#pause')
  const paused = await frames()
  await page.evaluate(() => { window.__tab(false); window.__tab(true) })
  await page.waitForTimeout(400)
  expect(await frames(), 'a hidden tab that is shown again does not end a pause').toBe(paused)
  expect(said).toEqual([])
})

test('the scene follows the window when its shape changes', async ({page}) => {
  const said = await open(page)
  await live(page)
  const camera = () => page.evaluate(() => { const {camera, renderer} = window.__exchange.stage; return {fov: camera.fov, aspect: Math.round(camera.aspect * 100) / 100, width: renderer.domElement.width, height: renderer.domElement.height} })
  const sharp = await page.evaluate(() => Math.min(devicePixelRatio, 2))          // the picture has up to two pixels for each point of a sharp screen
  expect(await camera()).toEqual({fov: 30, aspect: 1.6, width: 1440 * sharp, height: 900 * sharp})
  await page.setViewportSize({width: 1000, height: 1000})
  await page.waitForFunction(() => window.__exchange.stage.camera.fov === 46, null, {timeout: 3000})
  expect(await camera(), 'a window that is not wide gets the tall camera').toEqual({fov: 46, aspect: 1, width: 1000 * sharp, height: 1000 * sharp})
  await page.setViewportSize({width: 1440, height: 900})
  await page.waitForFunction(() => window.__exchange.stage.camera.fov === 30, null, {timeout: 3000})
  expect(await camera()).toEqual({fov: 30, aspect: 1.6, width: 1440 * sharp, height: 900 * sharp})
  expect(said).toEqual([])
})

test('the scene starts when the fonts do not arrive', async ({page}) => {
  await page.route(/\.woff2?$/, route => route.abort())
  await open(page)
  await live(page)
  await expect(page.locator('#pause')).toBeVisible()
  expect(await page.evaluate(() => document.fonts.check('900 100px Overpass')), 'the test took the font away').toBe(false)
  expect(await page.evaluate(() => window.__exchange.view.lettered), 'the lettering is drawn once, in the system font').toBe(1)
})

test('a font that arrives after the scene has started is drawn then', async ({page}) => {
  let release
  const held = new Promise(done => { release = done })
  await page.route(/\.woff2?$/, async route => { await held; await route.continue() })
  const said = []
  page.on('console', m => { if (['error', 'warning'].includes(m.type()) && ours(m.text(), browserOf(page))) said.push(`${m.type()}: ${m.text()}`) })
  // the frozen frame is the same picture each time, so a change in it is a change of the lettering; a font that is held also holds the page's load event
  await page.goto('/?still=1', {waitUntil: 'domcontentloaded'})
  await live(page)
  const state = () => page.evaluate(() => ({there: document.fonts.check('900 100px Overpass') && document.fonts.check('800 40px Overpass'), lettered: window.__exchange.view.lettered}))
  const headline = () => page.evaluate(() => window.__exchange.snapshot('image/png', 1, 720, 450))
  expect(await state(), 'the scene started with no font, and drew its lettering once').toEqual({there: false, lettered: 1})
  const before = await headline()
  expect(await headline(), 'the frozen frame is the same picture each time').toBe(before)
  release()
  await page.waitForFunction(() => window.__exchange.view.lettered === 2, null, {timeout: 8000})
  expect(await state()).toEqual({there: true, lettered: 2})
  expect(await headline(), 'the lettering is drawn again in the font').not.toBe(before)
  await page.waitForTimeout(500)
  expect((await state()).lettered, 'and it is drawn again once').toBe(2)
  expect(said).toEqual([])
})

test('a lamp heats when its line gets a cord, and cools more slowly when the cord leaves', async ({page}) => {
  const said = await open(page)
  await live(page)
  // six seconds of the robot's own work, looked at in every frame
  const seen = await page.evaluate(() => new Promise(done => {
    const x = window.__exchange, lamps = x.view.lamps, seen = {heating: 0, cooling: 0, wrong: []}, t0 = performance.now(), changed = new Map()
    x.board.on(event => changed.set(event.line, performance.now()))
    // The scene starts in the middle of the robot's work, so a lamp can be on its way already: its line changed before this watch began.
    for (const line of x.board.lines.values()) if (lamps.level(line.id) !== (line.lamp !== 'off' ? 1 : 0)) changed.set(line.id, t0)
    const frame = () => {
      const now = performance.now()
      for (const line of x.board.lines.values()) {
        const level = lamps.level(line.id), on = line.lamp !== 'off', since = now - (changed.get(line.id) ?? -1e9)
        if (level > .05 && level < .95) { if (on) seen.heating++; else seen.cooling++ }
        if (line.lamp !== 'flash' && since > 1500 && level !== (on ? 1 : 0)) seen.wrong.push(`${line.id} is ${line.lamp} at ${level}`)   // long after a change, a lamp is full or dark
      }
      if (now - t0 < 6000) requestAnimationFrame(frame); else done(seen)
    }
    requestAnimationFrame(frame)
  }))
  expect(seen.heating, 'frames in which a lamp was on its way up').toBeGreaterThan(0)
  expect(seen.cooling, 'frames in which a lamp was on its way down').toBeGreaterThan(seen.heating)        // it cools more slowly than it heats
  expect(seen.wrong).toEqual([])
  expect(said).toEqual([])
})

/**
 * Runs in the page. The colours of the frozen frame at a place by each lamp of the side bays, where no cord and no arm
 * is in front of the board: the middle value of red + green + blue, of 765, for the lit lamps and for the dark ones.
 * place: beside is along the panel and up is toward the next row, from the middle of the lamp.
 */
const BY_LAMP = `async (x, beside, up) => {
  const canvas = x.stage.renderer.domElement, w = canvas.width, h = canvas.height
  const img = new Image(); img.src = x.snapshot('image/png', 1, w, h); await img.decode()
  const flat = document.createElement('canvas'); flat.width = w; flat.height = h
  const pen = flat.getContext('2d', {willReadFrequently: true}); pen.drawImage(img, 0, 0)
  const at = x.stage.camera.position.clone(), lit = [], dark = [], middle = list => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]
  for (const line of x.board.lines.values()) {
    if (line.bay === 'AGENTS') continue
    const turn = 2 * Math.atan2(line.q[1], line.q[3])
    at.set(line.p[0] + beside * Math.cos(turn), line.p[1] + x.layout.lamp.dy + up, line.p[2] - beside * Math.sin(turn)).project(x.stage.camera)
    const [r, g, b] = pen.getImageData(Math.round((at.x * .5 + .5) * w), Math.round((-at.y * .5 + .5) * h), 1, 1).data
    ;(line.lamp === 'off' ? dark : lit).push(r + g + b)
  }
  return {lit: middle(lit), dark: middle(dark), lamps: lit.length}
}`

test('the glass of a lit lamp glows, and a lit lamp lights the paint round it but not the number card above it', async ({page}) => {
  const said = await open(page, '/?still=1')
  await live(page)
  // Each place is looked at with the light of the lamps on the panel, and with that light taken away. The glow of the
  // glass itself is in both pictures.
  const got = await page.evaluate(async byLamp => {
    const x = window.__exchange, by = eval(`(${byLamp})`), light = x.stage.scene.getObjectByName('the light of the lamps on the panel')
    const look = async () => ({glass: await by(x, 0, 0), paint: await by(x, .11, 0), card: await by(x, 0, .103)})
    const on = await look()
    light.visible = false
    const off = await look()
    light.visible = true
    return {on, off}
  }, BY_LAMP)
  console.log(`red + green + blue of 765. The glass: ${got.on.glass.lit} lit, ${got.on.glass.dark} dark. The paint beside a lit lamp: ${got.on.paint.lit}, and ${got.off.paint.lit} without the lamp's light. The card above a lit lamp: ${got.on.card.lit}, and ${got.off.card.lit} without.`)
  expect(got.on.glass.lamps).toBeGreaterThanOrEqual(5)
  expect(got.on.glass.lit, 'the glass of a lit lamp is bright').toBeGreaterThanOrEqual(600)
  expect(got.on.glass.dark, 'the glass of a dark lamp is dark').toBeLessThanOrEqual(400)
  expect(got.on.paint.lit - got.off.paint.lit, 'the paint by a lit lamp is brighter for the lamp\'s light').toBeGreaterThanOrEqual(20)
  expect(Math.abs(got.on.paint.dark - got.off.paint.dark), 'a dark lamp lights nothing').toBeLessThanOrEqual(2)
  expect(Math.abs(got.on.card.lit - got.off.card.lit), 'the light has the colour of the paint, so it stays off the card').toBeLessThanOrEqual(2)
  expect(said).toEqual([])
})

test('the picture gets less light toward its corners', async ({page}) => {
  await open(page, '/?still=1')
  await live(page)
  const got = await page.evaluate(async () => {
    const x = window.__exchange, falloff = x.stage.lens.lensFalloff, usual = falloff.value
    async function look() {
      const img = new Image(); img.src = x.snapshot('image/png', 1, 720, 450); await img.decode()
      const flat = document.createElement('canvas'); flat.width = 720; flat.height = 450
      const pen = flat.getContext('2d', {willReadFrequently: true}); pen.drawImage(img, 0, 0)
      const sum = (px, py) => { const [r, g, b] = pen.getImageData(px, py, 1, 1).data; return r + g + b }
      return {corner: sum(716, 4), middle: sum(360, 20)}                      // both on the wall
    }
    const lens = await look()
    falloff.value = 0
    const none = await look()
    falloff.value = usual
    return {lens, none, usual}
  })
  console.log(`a top corner of the wall, red + green + blue of 765: ${got.lens.corner} through the lens, ${got.none.corner} without it; the top middle: ${got.lens.middle} and ${got.none.middle}`)
  expect(got.usual).toBeGreaterThan(0)
  expect(got.none.corner - got.lens.corner, 'the corner loses light').toBeGreaterThanOrEqual(15)
  expect(got.none.corner - got.lens.corner, 'the corner loses more than the top middle').toBeGreaterThan((got.none.middle - got.lens.middle) * 2)
})

test('the live scene has the grain of a camera, and a still has none and is the same on every visit', async ({page}) => {
  await open(page)
  await live(page)
  await page.click('#pause')
  // nothing moves while the scene is paused, so two pictures of it differ only by their grain
  const paused = await page.evaluate(() => { const x = window.__exchange, shot = () => x.snapshot('image/png', 1, 720, 450); return {grain: x.stage.lens.lensGrain.value, same: shot() === shot()} })
  expect(paused.grain).toBeGreaterThan(0)
  expect(paused.same, 'two pictures of the paused scene have different grain').toBe(false)
  const stills = []
  for (let visit = 0; visit < 2; visit++) {
    await open(page, '/?still=1')
    await live(page)
    stills.push(await page.evaluate(() => { const x = window.__exchange, shot = () => x.snapshot('image/png', 1, 720, 450); return {grain: x.stage.lens.lensGrain.value, first: shot(), same: shot() === shot()} }))
  }
  expect(stills[0].grain).toBe(0)
  expect(stills[0].same, 'two pictures of one still are the same').toBe(true)
  expect(stills[1].first === stills[0].first, 'the still is the same on a second visit').toBe(true)
})

/**
 * Runs in the page. How uneven the thin steel trim under the cornice of the PROJECTS bay is in the frozen frame.
 * For each column of pixels it adds up the light in a strip that follows the trim, 3 pixels to each side of it. A line
 * that keeps its share of every pixel that it crosses gives the same sum in every column. A line that is drawn in some
 * pixels and lost in the others gives a sum that jumps. The answer is how far the sums are from a smooth curve.
 * The trim is 3.862 high and 0.148 in front of the bay's own origin (models/board.py, 'cornicetrim').
 */
const UNEVEN = `async (x) => {
  const canvas = x.stage.renderer.domElement, w = canvas.width, h = canvas.height
  const img = new Image(); img.src = x.snapshot('image/png', 1, w, h); await img.decode()
  const flat = document.createElement('canvas'); flat.width = w; flat.height = h
  const pen = flat.getContext('2d', {willReadFrequently: true}); pen.drawImage(img, 0, 0)
  const data = pen.getImageData(0, 0, w, h).data, light = (px, py) => { const i = (py * w + px) * 4; return data[i] * .299 + data[i + 1] * .587 + data[i + 2] * .114 }
  const bay = x.layout.bays.find(b => b.name === 'PROJECTS'), c = Math.cos(bay.ry), s = Math.sin(bay.ry), at = x.stage.camera.position.clone()
  const spot = along => { at.set(bay.p[0] + along * c + .148 * s, 3.862, bay.p[2] - along * s + .148 * c).project(x.stage.camera); return [(at.x * .5 + .5) * w, (-at.y * .5 + .5) * h] }
  const half = bay.width / 2 - .3, [x0] = spot(-half), [x1] = spot(half), rowAt = px => spot(-half + (px - x0) / (x1 - x0) * 2 * half)[1]
  const H = 3, sums = []
  for (let px = Math.max(0, Math.ceil(x0)); px <= Math.min(w - 1, Math.floor(x1)); px++) {
    const y = rowAt(px + .5); let sum = 0
    for (let row = Math.floor(y - H); row <= Math.floor(y + H); row++) sum += Math.max(0, Math.min(row + 1, y + H) - Math.max(row, y - H)) * light(px, row)
    sums.push(sum)
  }
  // the light changes slowly along the bay: take away the best curve of the second degree
  const n = sums.length, m = [0, 0, 0, 0, 0], b = [0, 0, 0], t = i => i / (n - 1) * 2 - 1
  sums.forEach((v, i) => { for (let k = 0; k < 5; k++) m[k] += t(i) ** k; for (let k = 0; k < 3; k++) b[k] += v * t(i) ** k })
  const det = (a1, a2, a3, b1, b2, b3, c1, c2, c3) => a1 * (b2 * c3 - b3 * c2) - a2 * (b1 * c3 - b3 * c1) + a3 * (b1 * c2 - b2 * c1)
  const all = det(m[0], m[1], m[2], m[1], m[2], m[3], m[2], m[3], m[4])
  const k0 = det(b[0], m[1], m[2], b[1], m[2], m[3], b[2], m[3], m[4]) / all, k1 = det(m[0], b[0], m[2], m[1], b[1], m[3], m[2], b[2], m[4]) / all, k2 = det(m[0], m[1], b[0], m[1], m[2], b[1], m[2], m[3], b[2]) / all
  let off = 0; sums.forEach((v, i) => { off += (v - k0 - k1 * t(i) - k2 * t(i) ** 2) ** 2 })
  return {uneven: Math.sqrt(off / n), columns: n}
}`

test('a part thinner than a pixel is not broken into dashes: the scene is drawn with four samples of each pixel', async ({page}) => {
  const said = await open(page, '/?still=1')
  await live(page)
  // the same frame with four samples of each pixel, and with one
  const got = await page.evaluate(async uneven => {
    const x = window.__exchange, measure = eval(`(${uneven})`), picture = x.stage.smooth.target
    const four = await measure(x)
    picture.samples = 0; picture.dispose()                              // the library makes the picture again, with the new count
    const one = await measure(x)
    picture.samples = x.stage.samples; picture.dispose()
    const again = await measure(x)
    return {samples: x.stage.samples, four, one, again}
  }, UNEVEN)
  console.log(`the trim under a cornice, over ${got.four.columns} columns: uneven by ${got.four.uneven.toFixed(1)} with four samples of each pixel, and by ${got.one.uneven.toFixed(1)} with one`)
  expect(got.samples).toBe(4)
  expect(got.four.columns).toBeGreaterThanOrEqual(300)
  expect(got.four.uneven, 'the trim is much more even with four samples').toBeLessThan(got.one.uneven * .7)
  expect(got.again.uneven).toBeCloseTo(got.four.uneven, 5)
  expect(said).toEqual([])
})

/** Runs in the page. Is the scene drawn, and does the filter on the finished picture work on it? */
const WITH_FILTER = `async (x) => {
  const shot = () => x.snapshot('image/png', 1, 720, 450), filter = x.stage.filter
  const on = shot()
  const img = new Image(); img.src = on; await img.decode()
  const flat = document.createElement('canvas'); flat.width = 720; flat.height = 450
  const pen = flat.getContext('2d', {willReadFrequently: true}); pen.drawImage(img, 0, 0)
  const wall = [...pen.getImageData(360, 20, 1, 1).data]
  let changes = null
  if (filter) { filter.enabled = false; changes = shot() !== on; filter.enabled = true }
  return {samples: x.stage.samples, smooth: x.stage.smooth !== null, filter: filter !== null, changes, wall, same: shot() === on}
}`
const yellow = ([r, g, b, a]) => r > 180 && g > 130 && b < 100 && a === 255

test('a graphics card that cannot multisample the scene gets the filter on the finished picture', async ({page}) => {
  // the card offers no sample count for the scene's kind of picture
  await page.addInitScript(() => { WebGL2RenderingContext.prototype.getInternalformatParameter = () => new Int32Array(0) })
  const said = await open(page, '/?still=1')
  await live(page)
  const got = await page.evaluate(m => eval(`(${m})`)(window.__exchange), WITH_FILTER)
  expect(got.samples).toBe(0)
  expect(got.smooth).toBe(false)
  expect(got.filter, 'the filter is in the chain of effects').toBe(true)
  expect(got.changes, 'the filter changes the picture').toBe(true)
  expect(got.same).toBe(true)
  expect(yellow(got.wall), `the scene is drawn: the wall is ${got.wall}`).toBe(true)
  expect(said).toEqual([])
})

/** Firefox has a warning of its own for a picture that the card did not make. The two tests below make that fault. */
const notMade = line => /checkFramebufferStatus: Framebuffer not complete/.test(line)

test('a graphics card that offers samples and then does not make the picture for them goes to the filter', async ({page}) => {
  // the card lists its sample counts as usual, and then makes no storage for a multisampled picture of 16-bit floats
  await page.addInitScript(() => {
    const make = WebGL2RenderingContext.prototype.renderbufferStorageMultisample
    WebGL2RenderingContext.prototype.renderbufferStorageMultisample = function (target, samples, format, width, height) {
      if (format !== this.RGBA16F) make.call(this, target, samples, format, width, height)
    }
  })
  const said = await open(page, '/?still=1')
  await live(page)
  const got = await page.evaluate(m => eval(`(${m})`)(window.__exchange), WITH_FILTER)
  expect(got.samples, 'the stage gave the samples up').toBe(0)
  expect(got.smooth).toBe(false)
  expect(got.filter).toBe(true)
  expect(got.changes).toBe(true)
  expect(yellow(got.wall), `the scene is drawn: the wall is ${got.wall}`).toBe(true)
  expect(said.filter(line => !notMade(line))).toEqual([])
})

test('the scene runs on with the filter after the graphics card fails to make the multisampled picture at a new size', async ({page}) => {
  // the first picture is made; a picture of any later size is not, as when the card has no memory left for it
  await page.addInitScript(() => {
    const make = WebGL2RenderingContext.prototype.renderbufferStorageMultisample
    WebGL2RenderingContext.prototype.renderbufferStorageMultisample = function (target, samples, format, width, height) {
      if (format !== this.RGBA16F || !window.__noMore) make.call(this, target, samples, format, width, height)
    }
  })
  const said = await open(page)
  await live(page)
  expect(await page.evaluate(() => window.__exchange.stage.samples)).toBe(4)
  await page.evaluate(() => { window.__noMore = true })
  await page.setViewportSize({width: 1280, height: 800})
  await page.waitForFunction(() => window.__exchange.stage.samples === 0, null, {timeout: 5000})
  const frames = await page.evaluate(() => window.__exchange.stage.frames)
  await page.waitForFunction(was => window.__exchange.stage.frames > was + 30, frames)
  await page.click('#pause')                                            // so that two pictures differ only by the filter
  const got = await page.evaluate(m => eval(`(${m})`)(window.__exchange), WITH_FILTER)
  expect(got.filter).toBe(true)
  expect(got.changes, 'the filter changes the picture').toBe(true)
  expect(yellow(got.wall), `the scene is drawn: the wall is ${got.wall}`).toBe(true)
  expect(said.filter(line => !notMade(line))).toEqual([])
})

// ---------- the side bays ----------
// A window of 1728 by 1000 shows every line of the side bays, so the robot goes to them and their lines take a click.
// The window of the tests above (1440 by 900) cuts the right bay, so there the robot keeps to the centre.
test.describe('in a window that shows the whole board', () => {
  test.use({viewport: {width: 1728, height: 1000}})
  const SAID = {PROJECTS: /^Project \S+ opened on line \d+ of the Projects panel$/, 'PULL REQUESTS': /^Pull request \d+, (opened|checks passed|merged), on line \d+ of the Pull requests panel$/}
  const CARD = {PROJECTS: /^\S+\s*Project opened$/, 'PULL REQUESTS': /^PR #\d+\s*(Opened|Checks passed|Merged)$/}
  const stoolAt = (page, bay, timeout = 9000) => page.waitForFunction(bay => { const p = window.__exchange.robot.place; return p.at === bay && !p.moving }, bay, {timeout})
  const focused = page => page.evaluate(() => document.activeElement?.dataset?.line ?? document.activeElement?.id ?? '')

  test('the robot goes to a side bay by itself, plugs cords in there, and comes back', async ({page}) => {
    const said = await open(page)
    await live(page)
    expect(await page.evaluate(() => window.__exchange.sides)).toBe(true)
    await page.evaluate(() => { const x = window.__exchange; x.byBay = {}; x.robot.on(e => { if (e.type === 'plugged') x.byBay[e.bay] = (x.byBay[e.bay] ?? 0) + 1 }) })
    // where the stool and a shoulder are drawn, read from the scene itself
    const drawn = () => page.evaluate(() => {
      const x = window.__exchange, v = x.stage.camera.position.clone(), at = name => { x.stage.scene.getObjectByName(name).getWorldPosition(v); return [v.x, v.y, v.z] }
      const {angle} = x.robot.place, arm = at('UpperArm')
      return {angle, stool: at('Stool'), arm, roots: x.robot.pose().arms.map(a => x.robot.rail.toRoom(angle, a.root))}
    })
    const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    const first = await drawn()
    expect(first.angle).toBe(0)
    await stoolAt(page, 'PROJECTS')
    const there = await drawn(), want = await page.evaluate(p => window.__exchange.robot.rail.toRoom(window.__exchange.robot.place.angle, p), first.stool)
    expect(there.angle).toBeCloseTo(-0.47, 5)
    expect(far(there.stool, want), 'the stool is drawn where the rules put it').toBeLessThan(0.01)
    expect(far(there.stool, first.stool), 'which is not where it was').toBeGreaterThan(2.5)
    expect(Math.min(...there.roots.map(r => far(r, there.arm))), 'and an arm is drawn at its shoulder there').toBeLessThan(0.01)
    // the whole robot is in the picture there: its shoulders, 1.25 to each side of the seat
    const edges = await page.evaluate(() => {
      const x = window.__exchange, {angle} = x.robot.place, [, , z] = x.layout.robot.seat
      return [-1.25, 1.25].map(dx => x.stage.camera.position.clone().set(...x.robot.rail.toRoom(angle, [dx, 2.1, z])).project(x.stage.camera).x)
    })
    for (const e of edges) expect(Math.abs(e), 'a shoulder, from -1 at the left border to 1 at the right').toBeLessThan(1)
    await page.waitForFunction(() => window.__exchange.byBay.PROJECTS >= 2, null, {timeout: 7000})
    await expect(page.locator('.card').filter({hasText: 'Project opened'}).first(), 'a card says what the plug means').toHaveText(CARD.PROJECTS)
    await stoolAt(page, 'AGENTS')
    await page.waitForFunction(() => window.__exchange.byBay.AGENTS >= 1, null, {timeout: 5000})
    expect(said).toEqual([])
  })

  for (const bay of ['PROJECTS', 'PULL REQUESTS']) test(`a click on a free line of the ${bay} bay puts a cord in it within 4 seconds`, async ({page}) => {
    const said = await open(page)
    await live(page)
    let id, p
    for (let tries = 0; tries < 8; tries++) {
      id = await page.evaluate(bay => { const x = window.__exchange, free = x.board.free(bay).filter(id => x.board.lines.get(id).row > 1); return free[Math.floor(free.length / 2)] }, bay)
      p = await pointAt(page, id)
      if (await isFree(page, id)) break
    }
    await expect(page.locator('#scene'), 'the pointer keeps its arrow').toHaveCSS('cursor', 'auto')
    // the times are taken inside the page, from the click itself
    await page.evaluate(id => {
      const x = window.__exchange, line = x.board.lines.get(id), probe = x.probe = {id, from: x.robot.place.at}
      document.getElementById('scene').addEventListener('click', () => {
        const t0 = performance.now(), from = x.robot.pose().head.yaw
        probe.gap = Math.abs(x.robot.look(id) - from)
        const poll = () => {
          const now = performance.now() - t0
          if (probe.turned === undefined && (x.robot.pose().head.yaw - from) / (x.robot.look(id) - from) >= .25) probe.turned = now
          if (probe.there === undefined && x.robot.place.at === line.bay && !x.robot.place.moving) probe.there = now
          if (line.cord) probe.plugged = now; else requestAnimationFrame(poll)
        }
        poll()
      }, {once: true, capture: true})
    }, id)
    await page.mouse.click(p.x, p.y)
    await page.waitForFunction(() => window.__exchange.probe.plugged !== undefined, null, {timeout: 6000})
    const probe = await page.evaluate(() => window.__exchange.probe)
    console.log(`click on ${id} with the stool at ${probe.from}: the head has a quarter of its turn after ${Math.round(probe.turned)} ms, the stool is there after ${Math.round(probe.there)} ms, the cord is in after ${Math.round(probe.plugged)} ms`)
    expect(probe.gap, 'the head had to turn').toBeGreaterThan(.08)
    expect(probe.turned, 'the robot turns its head to the line within 0.1 seconds').toBeLessThanOrEqual(100)
    expect(probe.there, 'the stool goes to the bay').toBeLessThan(probe.plugged)
    expect(probe.plugged, 'the cord is in the line within 4 seconds').toBeLessThanOrEqual(4000)
    await expect(page.locator('#said')).toHaveText(SAID[bay])
    expect(await page.locator('.card').evaluateAll(cards => cards.map(c => c.hidden ? '' : c.innerText)), 'a card says what the plug means').toContainEqual(expect.stringMatching(CARD[bay]))
    expect(await page.evaluate(id => window.__exchange.board.lines.get(id).lamp, id)).toBe('lit')
    expect(said).toEqual([])
  })

  test('each bay has its own grid for the keyboard, from left to right', async ({page, browserName}) => {
    const said = await open(page)
    await live(page)
    const grids = page.getByRole('grid')
    await expect(grids).toHaveCount(3)
    expect(await grids.evaluateAll(all => all.map(g => [g.getAttribute('aria-label'), g.getAttribute('aria-describedby'), g.querySelectorAll('button').length, g.querySelectorAll('button[tabindex="0"]').length])))
      .toEqual([['Lines of the PROJECTS bay', 'keys', 35, 1], ['Lines of the AGENTS bay', 'keys', 55, 1], ['Lines of the PULL REQUESTS bay', 'keys', 35, 1]])
    for (const start of [/^PROJECTS-\d\d$/, /^AGENTS-\d\d$/, /^PULL REQUESTS-\d\d$/]) { await page.keyboard.press('Tab'); expect(await focused(page), 'Tab stops once at each grid').toMatch(start) }
    await page.keyboard.press(nextControl(browserName))
    expect(await focused(page), 'and then leaves the lines').toBe('pause')
    // the label of a line at the border of the picture is whole, and its ring is on the socket
    await page.keyboard.press('Shift+Tab')
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp')
    await page.keyboard.press('End')
    expect(await focused(page), 'the top row of the right bay, at its right end').toBe('PULL REQUESTS-35')
    await page.waitForTimeout(400)
    const edge = page.locator('#lines button[data-line="PULL REQUESTS-35"]'), [label, at] = [await edge.boundingBox(), await where(page, 'PULL REQUESTS-35')]
    const ring = await edge.evaluate(b => { const s = getComputedStyle(b, '::after'), box = b.getBoundingClientRect(); return box.left + parseFloat(s.left) + parseFloat(s.marginLeft) + parseFloat(s.width) / 2 + parseFloat(s.borderLeftWidth) })
    expect(label.x + label.width, 'the label is inside the picture').toBeLessThanOrEqual(1728 - 8 + 1)
    expect(at.x - (label.x + label.width / 2), 'it moved to the left for that').toBeGreaterThan(5)
    expect(at.y - (label.y + label.height), 'and it is above the socket').toBeGreaterThan(0)
    expect(Math.abs(ring - at.x), 'the ring stays on the socket').toBeLessThan(4)
    for (let i = 0; i < 2; i++) await page.keyboard.press('Shift+Tab')
    for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowUp')
    await page.keyboard.press('Home')
    expect(await focused(page), 'the top row of the left bay, at its left end').toBe('PROJECTS-29')
    await page.keyboard.press('End')
    expect(await focused(page)).toBe('PROJECTS-35')
    await page.keyboard.press('ArrowRight')
    expect(await focused(page), 'the arrow keys stay inside the bay').toBe('PROJECTS-35')
    await page.keyboard.press('ArrowDown')
    let id = await focused(page)
    expect(id).toBe('PROJECTS-28')
    await expect(page.locator('#keys')).toBeVisible()
    for (let i = 0; i < 6 && !(await isFree(page, id)); i++) { await page.keyboard.press('ArrowLeft'); id = await focused(page) }
    // the focused line has its label over its socket
    await page.waitForTimeout(400)
    const [box, socket] = [await page.locator(`#lines button[data-line="${id}"]`).boundingBox(), await where(page, id)]
    expect(Math.abs(box.x + box.width / 2 - socket.x), 'the label is over the socket').toBeLessThan(4)
    expect(socket.y - (box.y + box.height), 'the label is above the socket').toBeGreaterThan(0)
    const t0 = Date.now(), n = Number(id.slice(-2))
    await page.keyboard.press('Enter')
    await page.waitForFunction(id => window.__exchange.board.lines.get(id).cord, id, {timeout: 6000})
    expect(Date.now() - t0, 'the cord is in the line within 4 seconds').toBeLessThanOrEqual(4000)
    await expect(page.locator('#said')).toHaveText(new RegExp(`^Project \\S+ opened on line ${n} of the Projects panel$`))
    expect(await focused(page), 'the focus stays on the line').toBe(id)
    await expect(page.locator(`#lines button[data-line="${id}"]`)).toHaveText(`Line ${n}, in use`)
    expect(said).toEqual([])
  })

  test('"Sit at the board" brings the robot back to the centre and shuts the side bays', async ({page}) => {
    const said = await open(page)
    await live(page)
    const line = await page.evaluate(() => { const x = window.__exchange, id = x.board.free('PULL REQUESTS')[10]; return x.robot.send(id) && id })
    expect(line).toMatch(/^PULL REQUESTS-\d\d$/)
    await page.waitForFunction(() => window.__exchange.robot.place.at === 'PULL REQUESTS', null, {timeout: 3000})
    // the robot comes back as fast as for a click: the near view shows only the centre bay
    await page.evaluate(() => {
      const x = window.__exchange
      document.getElementById('seat').addEventListener('click', () => {
        const t0 = performance.now(), poll = () => { const p = x.robot.place; if (p.at === 'AGENTS' && !p.moving && p.angle === 0) x.back = performance.now() - t0; else requestAnimationFrame(poll) }
        poll()
      }, {once: true})
    })
    await page.locator('#seat').click()
    expect(await page.evaluate(() => window.__exchange.sides)).toBe(false)
    await expect(page.getByRole('grid')).toHaveCount(1)
    await page.waitForFunction(() => window.__exchange.back !== undefined, null, {timeout: 7000})
    const back = await page.evaluate(() => window.__exchange.back)
    console.log(`"Sit at the board" with the robot at a side bay: it is back at the centre after ${Math.round(back)} ms`)
    expect(back, 'the robot is back within 2 seconds').toBeLessThanOrEqual(2000)
    expect(await page.evaluate(() => { const x = window.__exchange; return x.robot.send(x.board.free('PROJECTS')[0]) }), 'a side line takes no cord now').toBe(false)
    // a click on a side line that the near view shows does nothing, and the robot stays for longer than it works at the centre by itself
    await page.waitForTimeout(1200)                                // the view has moved in
    const shown = await page.evaluate(() => {
      const x = window.__exchange, v = x.stage.camera.position.clone()
      return x.board.free('PULL REQUESTS').concat(x.board.free('PROJECTS')).find(id => { v.set(...x.board.lines.get(id).p).project(x.stage.camera); return Math.abs(v.x) < .93 && Math.abs(v.y) < .8 })
    })
    expect(shown, 'the near view shows a free line of a side bay').toMatch(/^(PROJECTS|PULL REQUESTS)-\d\d$/)
    const p = await where(page, shown), before = await page.locator('#said').textContent()
    await page.evaluate(() => { const x = window.__exchange; x.left = false; const watch = () => { if (x.robot.place.at !== 'AGENTS') x.left = true; if (window.__exchange === x) requestAnimationFrame(watch) }; watch() })
    await page.mouse.click(p.x, p.y)
    await page.waitForTimeout(9000)
    expect(await page.evaluate(() => window.__exchange.left), 'the robot stays at the centre in the near view').toBe(false)
    expect(await isFree(page, shown), 'the side line took no cord').toBe(true)
    expect(await page.locator('#said').textContent(), 'and the page said nothing new').toBe(before)
    expect(await page.evaluate(() => window.__exchange.robot.pose().cords.size), 'every cord is in a line or in a hand').toBe(14)
    await page.locator('#seat').click()
    expect(await page.evaluate(() => window.__exchange.sides), 'a step back opens the side bays again').toBe(true)
    await expect(page.getByRole('grid')).toHaveCount(3)
    expect(said).toEqual([])
  })

  test('a card for a line at the border of the picture stands beside the line, inside the picture', async ({page}) => {
    const said = await open(page)
    await live(page)
    // the left column of the left bay goes to the left arm, and the right column of the right bay to the right arm:
    // on their arm's side these cards would leave the picture
    for (const [bay, col] of [['PROJECTS', 0], ['PULL REQUESTS', 6]]) {
      const id = await page.evaluate(([bay, col]) => { const x = window.__exchange, id = x.board.free(bay).find(id => x.board.lines.get(id).col === col && x.board.lines.get(id).row > 0); return x.robot.send(id) && id }, [bay, col])
      expect(id, `a free line in column ${col} of ${bay}`).toBeTruthy()
      await page.waitForFunction(id => window.__exchange.board.lines.get(id).cord, id, {timeout: 6000})
      await page.waitForTimeout(250)
      const line = await where(page, id)
      const card = await page.locator('.card').filter({hasText: bay === 'PROJECTS' ? 'Project opened' : 'PR #'}).last().boundingBox()
      expect(card.x + card.width < line.x - 10 || card.x > line.x + 10, `the card of ${id} is beside its line, and not over its lamp`).toBe(true)
      expect(card.x).toBeGreaterThanOrEqual(10)
      expect(card.x + card.width).toBeLessThanOrEqual(1728 - 10)
      expect(Math.abs(card.y + 70 - line.y), 'and it is at the height of its line').toBeLessThan(3)
    }
    expect(said).toEqual([])
  })

  test('a narrower window shuts the side bays, and the keyboard keeps a place', async ({page}) => {
    const said = await open(page)
    await live(page)
    await page.keyboard.press('Tab')
    const asked = await focused(page)
    expect(asked).toMatch(/^PROJECTS-\d\d$/)
    await page.keyboard.press('Enter')                             // the robot starts for this line, and then the window gets narrower
    await page.setViewportSize({width: 1440, height: 900})
    await page.waitForFunction(() => window.__exchange.sides === false, null, {timeout: 3000})
    await expect(page.getByRole('grid')).toHaveCount(1)
    expect(await focused(page), 'the focus goes to the AGENTS bay when its grid goes away').toMatch(/^AGENTS-\d\d$/)
    await expect(page.locator('#said'), 'the page says that the line was dropped').toHaveText(`Line ${Number(asked.slice(-2))} is out of the picture now, and has no cord`)
    await page.waitForTimeout(2500)
    expect(await isFree(page, asked)).toBe(true)
    await page.setViewportSize({width: 1728, height: 1000})
    await page.waitForFunction(() => window.__exchange.sides === true, null, {timeout: 3000})
    await expect(page.getByRole('grid')).toHaveCount(3)
    expect(said).toEqual([])
  })
})
