import {readFileSync} from 'node:fs'
import {expect, it} from 'vitest'
import {createRail} from '../../src/scene/rail.js'
import {layout} from './fixture.js'

const real = JSON.parse(readFileSync('public/models/layout.json', 'utf8'))

for (const [name, l] of [['the fixture', layout()], ['the layout that Blender writes', real]]) {
  const rail = createRail(l)
  it(`${name}: the bays face one point, 6.619 behind the seat`, () => {
    expect(rail.pivot[0]).toBe(0)
    expect(rail.pivot[2]).toBeCloseTo(8.339, 3)
    expect(rail.radius).toBeCloseTo(6.619, 3)
  })
  it(`${name}: the stations are at -0.47, 0 and 0.47, from left to right`, () => {
    expect([...rail.stations]).toEqual([['PROJECTS', -0.47], ['AGENTS', 0], ['PULL REQUESTS', 0.47]])
  })
  it(`${name}: in front of the AGENTS bay the robot's frame is the room, with no arithmetic`, () => {
    const p = [1.234, 2, 0.015]
    expect(rail.toRobot(0, p)).toBe(p)
    expect(rail.toRoom(0, p)).toBe(p)
    expect(rail.quat(0)).toEqual([0, 0, 0, 1])
  })
  it(`${name}: a point goes to the robot's frame and back`, () => {
    const p = [-2.2, 1.6, 0.4], q = rail.toRoom(0.31, rail.toRobot(0.31, p))
    for (let k = 0; k < 3; k++) expect(q[k]).toBeCloseTo(p[k], 12)
  })
  it(`${name}: at its own station each bay is square in front of the robot, as the AGENTS bay is`, () => {
    for (const bay of l.bays) {
      const angle = rail.stations.get(bay.name), lines = l.sockets.filter(s => s.bay === bay.name).map(s => ({...s, at: rail.toRobot(angle, s.p)}))
      const zs = lines.map(s => s.at[2]), xs = lines.map(s => s.at[0])
      expect(Math.max(...zs) - Math.min(...zs), `${bay.name} is flat`).toBeLessThan(1e-4)
      expect(zs[0], `${bay.name} is in front of the seat`).toBeGreaterThan(-0.2)
      expect(zs[0]).toBeLessThan(0.02)
      expect(Math.min(...xs) + Math.max(...xs), `${bay.name} has its middle in front of the robot`).toBeCloseTo(0, 4)
      expect(Math.max(...xs)).toBeLessThan(2.11)
      // the columns run from left to right, as the robot sees them
      const row = lines.filter(s => s.row === 0).sort((a, b) => a.col - b.col)
      for (let c = 1; c < row.length; c++) expect(row[c].at[0]).toBeGreaterThan(row[c - 1].at[0])
      // and the frame's turn is the turn of the bay's sockets
      const q = rail.quat(angle)
      for (let k = 0; k < 4; k++) expect(q[k]).toBeCloseTo(lines[0].q[k], 5)
    }
  })
  it(`${name}: the seat stays at the same distance from the point`, () => {
    for (const angle of rail.stations.values()) {
      const seat = rail.toRoom(angle, l.robot.seat)
      expect(Math.hypot(seat[0] - rail.pivot[0], seat[2] - rail.pivot[2])).toBeCloseTo(rail.radius, 9)
    }
    const right = rail.toRoom(0.47, l.robot.seat)
    expect(right[0]).toBeCloseTo(2.998, 2); expect(right[2]).toBeCloseTo(2.437, 2)
  })
}
it('refuses side bays that face two points', () => {
  const l = layout(); l.bays[0] = {...l.bays[0], ry: 0.6}
  expect(() => createRail(l)).toThrow('do not face one point')
})
