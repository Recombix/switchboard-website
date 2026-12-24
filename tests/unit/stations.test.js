import {Vector3} from 'three'
import {expect, it} from 'vitest'
import {cameraAt, firstScreen, headline, holds} from '../../src/scene/stations.js'
import {layout} from './fixture.js'

const L = layout(), head = [L.robot.seat[0], L.robot.hip + 2.3, L.robot.seat[2]]
const seen = (camera, p) => { const v = new Vector3(...p).project(camera); return Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z < 1 }

for (const aspect of [.46, .5, 1, 1.2, 1.6, 1.78, 2.4]) it(`shows the robot's head, the AGENTS bay and the whole headline at aspect ${aspect}`, () => {
  const camera = cameraAt(firstScreen(aspect).wide, aspect), h = headline(aspect)
  expect(seen(camera, head), 'head').toBe(true)
  for (const x of [-2.35, 2.35]) for (const y of [1.2, 3.8]) expect(seen(camera, [x, y, 0]), `bay corner ${x} ${y}`).toBe(true)
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) expect(seen(camera, [h.p[0] + sx * h.width / 2, h.p[1] + sy * h.height / 2, h.p[2]]), `headline corner ${sx} ${sy}`).toBe(true)
  expect(h.width).toBeGreaterThan(4)
})
for (const aspect of [.5, 1.6]) it(`the near camera shows the robot's head and the middle of the AGENTS bay at aspect ${aspect}`, () => {
  const camera = cameraAt(firstScreen(aspect).near, aspect)
  expect(seen(camera, head)).toBe(true)
  expect(seen(camera, [0, 2.5, 0])).toBe(true)
})
it('paints two lines in a wide window and four in a tall one', () => {
  expect(headline(1.6).lines).toHaveLength(2)
  expect(headline(.5).lines).toHaveLength(4)
})
it('keeps the study\'s picture in a 16 by 10 window', () => {
  const h = headline(1.6)
  expect(h.width).toBeCloseTo(10.4, 1)
  expect(h.p[0]).toBeGreaterThan(-2.7); expect(h.p[0]).toBeLessThan(-1.8)
})

// ---------- when the side bays are open ----------
const sideLines = L.sockets.filter(s => s.bay !== 'AGENTS').map(s => s.p)
const whole = (w, h, view = 'wide') => holds(cameraAt(firstScreen(w / h)[view], w / h), sideLines)
for (const [w, h] of [[1728, 1000], [1920, 1080], [2560, 1080], [3440, 1440]]) it(`every line of the side bays is in the picture in a window of ${w} by ${h}`, () => expect(whole(w, h)).toBe(true))
for (const [w, h] of [[1440, 900], [1100, 850], [1024, 704], [900, 900], [900, 1600]]) it(`a window of ${w} by ${h} cuts the side bays`, () => expect(whole(w, h)).toBe(false))
it('the near view cuts the side bays in every window', () => {
  for (const [w, h] of [[1728, 1000], [2560, 1080], [3440, 1440], [1440, 900], [900, 900]]) expect(whole(w, h, 'near'), `${w} by ${h}`).toBe(false)
})
it('holds: a point on the border counts with an edge of 1, and a point behind the camera never counts', () => {
  const camera = cameraAt(firstScreen(1.6).wide, 1.6), border = new Vector3(.99, 0, .5).unproject(camera).toArray()
  expect(holds(camera, [border], 1)).toBe(true)
  expect(holds(camera, [border])).toBe(false)
  expect(holds(camera, [[0, 3, 40]], 1)).toBe(false)
  expect(holds(camera, [])).toBe(true)
})
