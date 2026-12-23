import {expect, it} from 'vitest'
import {createBoard} from '../../src/scene/board.js'
import {createRobot, reach, PHASE, DUR} from '../../src/scene/robot.js'
import {layout} from './fixture.js'

const sideOf = (b, id) => b.lines.get(id).p[0] < 0 ? -1 : 1
const make = () => {
  const l = layout(), b = createBoard(l)
  for (const c of l.cords) b.plug(c.id, b.free('AGENTS').find(id => sideOf(b, id) === c.side))
  return {l, b, r: createRobot(b, l, {random: () => 0.5})}
}
const runTo = (r, arm, phase) => { for (let i = 0; i < 2000 && !(arm.job && arm.phase === phase); i++) r.step(1 / 120) }
const until = (r, line, dt = 1 / 120) => {
  let t = 0, done = false
  r.on(e => { if (e.type === 'plugged' && e.line === line) done = true })
  while (!done && t < 5) { r.step(dt); t += dt }
  return t
}
const freeOn = (b, side) => b.free('AGENTS').filter(id => sideOf(b, id) === side)

it('the hand reaches every AGENTS socket', () => {
  const {l} = make()
  for (const s of l.sockets.filter(s => s.bay === 'AGENTS')) {
    const i = s.p[0] < 0 ? 0 : 1, sh = l.robot.shoulders[i], root = [sh[0], sh[1] + l.robot.hip, sh[2] + l.robot.seat[2]]
    expect(reach(root, [s.p[0], s.p[1], s.p[2] + 0.28], l.robot.upper, l.robot.fore, l.robot.extend, i ? 1 : -1).gap).toBeLessThan(1e-3)
  }
})
it('the elbow and the wrist keep the bone lengths', () => {
  const r = reach([0.72, 2.12, 1.69], [1.2, 3.0, 0.3], 0.95, 0.92, 0.9, 1), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
  expect(d([0.72, 2.12, 1.69], r.elbow)).toBeCloseTo(0.95, 3)
  expect(d(r.elbow, r.wrist)).toBeCloseTo(0.92 + r.ext, 2)
})
for (const p of ['REACH', 'PULL', 'CARRY']) it(`a click during ${p} changes the target at once`, () => {
  const {b, r} = make(), arm = r.arms[1]
  runTo(r, arm, PHASE[p])
  const old = arm.job.line, line = freeOn(b, 1).at(-1)
  expect(r.send(line)).toBe(true)
  expect(arm.job.line).toBe(line)
  expect(b.free('AGENTS')).toContain(old)
})
it('a click during PUSH waits, and a newer click replaces it', () => {
  const {b, r} = make(), arm = r.arms[1]
  runTo(r, arm, PHASE.PUSH)
  const [x, y] = freeOn(b, 1)
  r.send(x); r.send(y)
  expect(arm.waiting).toBe(y)
  expect(arm.job.line).not.toBe(y)
})
it('a click during RETURN starts the new job on the next step', () => {
  const {b, r} = make(), arm = r.arms[1]
  runTo(r, arm, PHASE.RETURN)
  const line = freeOn(b, 1)[0], hand = arm.hand.slice()
  r.send(line); r.step(1 / 120)
  expect(arm.job.line).toBe(line)
  expect(arm.phase).toBe(PHASE.REACH)
  expect(Math.hypot(...arm.hand.map((v, i) => v - hand[i]))).toBeLessThan(0.05)   // the hand does not jump
})
for (const p of ['REACH', 'PULL', 'CARRY', 'PUSH', 'RETURN']) for (const dt of [1 / 120, 1 / 60, 1 / 30]) it(`a click during ${p} is plugged in within 1.9 seconds at ${Math.round(1 / dt)} frames per second`, () => {
  const {b, r} = make(), arm = r.arms[0]
  runTo(r, arm, PHASE[p])
  const line = freeOn(b, -1).at(-1)
  r.send(line)
  expect(until(r, line, dt)).toBeLessThan(1.9)
  expect(b.lines.get(line)).toMatchObject({lamp: 'lit', reservedBy: null})
})
it('a line in the middle column goes to the right arm', () => {
  const {b, r} = make(), arm = r.arms[1]
  runTo(r, arm, PHASE.REACH)
  expect(b.lines.get('AGENTS-17').p[0]).toBe(0)
  r.send('AGENTS-17')
  expect(arm.job.line).toBe('AGENTS-17')
})
it('refuses a line that holds a cord, a side-bay line and an unknown line', () => {
  const {b, r} = make(), taken = [...b.lines.values()].find(l => l.cord).id
  expect(r.send(taken)).toBe(false)
  expect(r.send('PROJECTS-01')).toBe(false)
  expect(r.send('AGENTS-99')).toBe(false)
})
it('a plugged event names the agent and the job', () => {
  const {r} = make(), seen = []
  r.on(e => seen.push(e))
  for (let i = 0; i < 600; i++) r.step(1 / 120)
  expect(seen[0]).toMatchObject({type: 'plugged', agent: 'Claude Code', job: 'Fix the login test'})
})
it('runs for ten minutes with every cord seated or in a hand, and no line left reserved', () => {
  const {b, r} = make()
  for (let i = 0; i < 36000; i++) r.step(1 / 60)
  const pose = r.pose()
  expect(pose.cords.size).toBe(6)
  for (const arm of pose.arms) expect(arm.gap).toBeLessThan(1e-3)
  const reserved = [...b.lines.values()].filter(l => l.reservedBy).length
  expect(reserved).toBe(r.arms.filter(a => a.job).length)
})
it('phases last 2.49 seconds in all', () => expect(DUR.reduce((a, x) => a + x)).toBeCloseTo(2.49))
