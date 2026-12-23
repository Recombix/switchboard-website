// The unit tests use a layout made in JavaScript (fixture.js). The page uses the one that Blender writes.
// These tests fail when the two drift apart.
import {readFileSync} from 'node:fs'
import {expect, it} from 'vitest'
import {layout as fixture} from './fixture.js'

const real = JSON.parse(readFileSync('public/models/layout.json', 'utf8')), made = fixture()

it('has the same sockets, in the same places within 1 mm', () => {
  expect(real.sockets.map(s => s.id)).toEqual(made.sockets.map(s => s.id))
  for (const [i, s] of real.sockets.entries()) {
    const m = made.sockets[i]
    expect({bay: s.bay, row: s.row, col: s.col}).toEqual({bay: m.bay, row: m.row, col: m.col})
    for (let k = 0; k < 3; k++) expect(Math.abs(s.p[k] - m.p[k]), `${s.id} axis ${k}`).toBeLessThan(0.001)
    for (let k = 0; k < 4; k++) expect(Math.abs(s.q[k] - m.q[k]), `${s.id} turn ${k}`).toBeLessThan(0.001)
  }
})
it('has the same AGENTS cords', () => {
  const cords = real.cords.filter(c => c.bay === 'AGENTS').map(({id, bay, side, base}) => ({id, bay, side, base}))
  expect(cords).toEqual(made.cords.map(({id, bay, side, base}) => ({id, bay, side, base})))
})
it('has the same robot sizes', () => expect(real.robot).toEqual(made.robot))
it('seats each side-bay cord on a line of its own bay', () => {
  const ids = new Set(real.sockets.map(s => s.id)), fixed = real.cords.filter(c => c.bay !== 'AGENTS')
  expect(fixed).toHaveLength(8)
  for (const c of fixed) { expect(ids.has(c.line)).toBe(true); expect(c.line.startsWith(c.bay)).toBe(true) }
  expect(new Set(fixed.map(c => c.line)).size).toBe(8)
})
