import {Vector3} from 'three'
import {expect, it} from 'vitest'
import {cameraAt, firstScreen, headline} from '../../src/scene/stations.js'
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
