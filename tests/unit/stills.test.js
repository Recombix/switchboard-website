import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {expect, it} from 'vitest'
import {cameraAt, firstScreen, headline} from '../../src/scene/stations.js'
import {inWindow, STILLS, stillFor} from '../../src/site/stills.js'
import {layout} from './fixture.js'

const L = layout(), agents = L.sockets.filter(s => s.bay === 'AGENTS')
const shapeOf = still => still.width / still.height
/** Where a point of the scene is in a still, both from 0 to 1 with y from the top. */
const onStill = (still, p) => { const a = shapeOf(still), v = new Vector3(...p).project(cameraAt(firstScreen(a).wide, a)); return [(v.x + 1) / 2, (1 - v.y) / 2] }
/** What a window must show: the corners of the painted headline, the robot's head, and the outer sockets of the AGENTS bay. */
function marks(still) {
  const h = headline(shapeOf(still)), [x, y, z] = h.p, xs = agents.map(s => s.p[0]), ys = agents.map(s => s.p[1])
  return {
    headline: [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sy]) => [x + sx * h.width / 2, y + sy * h.height / 2, z]),
    head: [[L.robot.seat[0], L.robot.hip + 2.3, L.robot.seat[2]]],
    bay: [[Math.min(...xs), Math.max(...ys), 0], [Math.max(...xs), Math.max(...ys), 0], [Math.min(...xs), Math.min(...ys), 0], [Math.max(...xs), Math.min(...ys), 0]],
  }
}

it('gives every window from a tall phone to a very wide screen a still that shows the whole headline, the robot\'s head and the AGENTS bay', () => {
  const cut = []
  for (let aspect = .43; aspect <= 3.0001; aspect += .005) {
    const still = stillFor(aspect)
    for (const [name, points] of Object.entries(marks(still))) for (const p of points) {
      const [x, y] = inWindow(still, aspect, onStill(still, p))
      if (x < 0 || x > 1 || y < 0 || y > 1) cut.push(`${name} in a ${aspect.toFixed(3)} window, with ${still.file}: ${x.toFixed(3)}, ${y.toFixed(3)}`)
    }
  }
  expect(cut).toEqual([])
})
it('one still for all tall windows and one for all wide ones would cut the headline, which is why there are five', () => {
  const two = [{...STILLS[0], width: 1170, height: 2532}, {...STILLS.at(-1), width: 2880, height: 1800}], cut = new Set()
  for (const aspect of [.587, .8, 1.25, 1.33, 1.9, 2.4]) {
    const still = aspect < 1 ? two[0] : two[1]
    // the page showed these two from the middle
    const shown = ([x, y]) => { const own = shapeOf(still); return aspect <= own ? inWindow(still, aspect, [x, y]) : [x, (y - (1 - own / aspect) / 2) / (own / aspect)] }
    for (const p of marks(still).headline) { const [x, y] = shown(onStill(still, p)); if (x < 0 || x > 1 || y < 0 || y > 1) cut.add(aspect) }
  }
  expect([...cut]).toEqual([.587, .8, 1.25, 1.33, 1.9, 2.4])
})
it('each still has the headline of the windows that it serves: four lines in a tall window, two in a wide one', () => {
  let from = 0
  for (const still of STILLS) {
    const lines = headline(shapeOf(still)).lines.length
    for (const aspect of [from + .001, Math.min(still.below, 3) - .001]) expect(headline(aspect).lines.length, `${still.file} in a ${aspect} window`).toBe(lines)
    from = still.below
  }
})
it('the stills are in order, and each one between the first and the last is as wide as the widest window that it serves, so that only its sides are cut', () => {
  let from = 0
  for (const still of STILLS) {
    expect(still.below, 'the stills are in order').toBeGreaterThan(from)
    if (still !== STILLS[0] && still !== STILLS.at(-1)) expect(shapeOf(still), `${still.file} is as wide as the widest window that it serves`).toBeGreaterThan(still.below - .05)
    from = still.below
  }
})

// ---------- the page uses the table ----------
const html = readFileSync('index.html', 'utf8'), css = readFileSync('src/site/site.css', 'utf8')
it('the page\'s markup names the stills of the table, with the same limits and sizes', () => {
  const sources = [...html.matchAll(/<source media="\(max-aspect-ratio: (\d+)\/(\d+)\)" srcset="\/stills\/([^"]+)" width="(\d+)" height="(\d+)">/g)]
    .map(([, n, d, file, width, height]) => ({file, width: Number(width), height: Number(height), below: Number(n) / Number(d) + .001}))
  const [, file, width, height] = html.match(/<img src="\/stills\/([^"]+)"[^>]* width="(\d+)" height="(\d+)">/)
  const named = [...sources, {file, width: Number(width), height: Number(height), below: Infinity}]
  expect(named.map(s => ({...s, below: Math.round(s.below * 1000) / 1000}))).toEqual(STILLS)
})
it('the page lays a still over the whole first screen and holds it at the top, which is what the table is made for', () => {
  expect(css).toMatch(/#still img, #scene \{[^}]*object-fit: cover;/)
  expect(css).toMatch(/#still img \{ object-position: 50% 0; \}/)
})
