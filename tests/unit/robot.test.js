import {expect, it} from 'vitest'
import {createBoard} from '../../src/scene/board.js'
import {createRobot, reach, PHASE, DUR} from '../../src/scene/robot.js'
import {layout} from './fixture.js'

const sideOf = (b, id) => b.lines.get(id).p[0] < 0 ? -1 : 1
const make = () => {
  const l = layout(), b = createBoard(l)
  for (const c of l.cords) b.plug(c.id, c.line ?? b.free('AGENTS').find(id => sideOf(b, id) === c.side))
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
  expect(pose.cords.size).toBe(14)
  for (const arm of pose.arms) expect(arm.gap).toBeLessThan(1e-3)
  const reserved = [...b.lines.values()].filter(l => l.reservedBy).length
  expect(reserved).toBe(r.arms.filter(a => a.job).length)
})
it('phases last 2.49 seconds in all', () => expect(DUR.reduce((a, x) => a + x)).toBeCloseTo(2.49))

// ---------- the turn to a line that was asked for ----------
const yawTo = (b, line) => Math.max(-.6, Math.min(.6, -b.lines.get(line).p[0] * .34))
/** A free line on the arm's side whose direction is far from where the head looks now. */
const farLine = (b, r, side) => freeOn(b, side).map(id => ({id, gap: Math.abs(yawTo(b, id) - r.pose().twist - r.pose().head.yaw)})).sort((x, y) => y.gap - x.gap)[0]
const tenth = r => { for (let i = 0; i < 6; i++) r.step(1 / 60) }

for (const p of ['REACH', 'PULL', 'CARRY', 'RETURN']) it(`the head turns to the line within 0.1 seconds of a click during ${p}`, () => {
  const {b, r} = make(), arm = r.arms[1]
  runTo(r, arm, PHASE[p])
  const {id, gap} = farLine(b, r, 1), before = r.pose().head.yaw
  expect(gap, 'the test needs a line that is not where the head looks already').toBeGreaterThan(.1)
  expect(r.send(id)).toBe(true)
  expect(r.wanted).toBe(id)
  tenth(r)
  const want = yawTo(b, id) - r.pose().twist
  expect((r.pose().head.yaw - before) / (want - before), 'the part of the turn that is done').toBeGreaterThan(.4)
})
it('the head turns to the line within 0.1 seconds of a click while the arm rests', () => {
  const l = layout(), b = createBoard(l), r = createRobot(b, l, {random: () => 0.5})      // no cord is in the bay, so the arms have no work
  for (let i = 0; i < 120; i++) r.step(1 / 60)
  const id = b.free('AGENTS').find(id => sideOf(b, id) === 1 && Math.abs(yawTo(b, id)) > .3), before = r.pose().head.yaw
  expect(r.send(id)).toBe(true)
  tenth(r)
  expect((r.pose().head.yaw - before) / (yawTo(b, id) - r.pose().twist - before)).toBeGreaterThan(.4)
})
it('a click during the push is not looked at before the push ends', () => {
  const {b, r} = make(), arm = r.arms[1]
  runTo(r, arm, PHASE.PUSH)
  const line = freeOn(b, 1).at(-1)
  expect(r.send(line)).toBe(true)
  expect(r.wanted, 'the robot finishes the push first').toBe(null)
  for (let i = 0; i < 2000 && arm.phase === PHASE.PUSH; i++) r.step(1 / 120)
  r.step(1 / 120)
  expect(r.wanted).toBe(line)
})
it('the head stays on the line until its plug is in, and then follows the hands again', () => {
  const {b, r} = make(), arm = r.arms[1]
  runTo(r, arm, PHASE.REACH)
  const line = freeOn(b, 1).at(-1)
  r.send(line)
  while (!b.lines.get(line).cord) { expect(r.wanted).toBe(line); r.step(1 / 120) }
  expect(r.wanted).toBe(null)
})

// ---------- which plugs were asked for ----------
const plugs = r => { const all = []; r.on(e => { if (e.type === 'plugged') all.push(e) }); return all }
it('marks the plug of a click, and not the plugs that the robot makes by itself', () => {
  const {b, r} = make(), all = plugs(r)
  for (let i = 0; i < 600; i++) r.step(1 / 60)
  expect(all.length).toBeGreaterThan(3)
  expect(all.every(e => e.asked === false), 'ten seconds with no click').toBe(true)
  const line = freeOn(b, 1).at(-1)
  r.send(line); until(r, line)
  expect(all.find(e => e.line === line).asked).toBe(true)
})
it('marks both plugs when a second click arrives during the push of the first', () => {
  const {b, r} = make(), all = plugs(r), arm = r.arms[1]
  runTo(r, arm, PHASE.CARRY)
  const first = freeOn(b, 1).at(-1)
  r.send(first); runTo(r, arm, PHASE.PUSH)
  const second = freeOn(b, 1).at(-1)
  expect(second).not.toBe(first)
  r.send(second); until(r, second)
  expect(all.filter(e => e.asked).map(e => e.line)).toEqual([first, second])
})
it('marks the plug when the click is on the line that the arm was going to already', () => {
  const {r} = make(), all = plugs(r), arm = r.arms[1]
  runTo(r, arm, PHASE.CARRY)
  const line = arm.job.line
  expect(r.send(line)).toBe(true)
  until(r, line)
  expect(all.find(e => e.line === line).asked).toBe(true)
})
it('only the latest click counts: a click on the other side replaces one that waits', () => {
  const {b, r} = make(), all = plugs(r), [left, right] = r.arms
  runTo(r, left, PHASE.PUSH)
  const waits = freeOn(b, -1).at(-1)
  expect(r.send(waits)).toBe(true)
  expect(left.waiting).toBe(waits)
  const latest = freeOn(b, 1).at(-1)
  expect(r.send(latest)).toBe(true)
  expect(left.waiting, 'the click that waited is replaced').toBe(null)
  until(r, latest)
  for (let i = 0; i < 240; i++) r.step(1 / 60)
  expect(all.filter(e => e.asked).map(e => e.line)).toEqual([latest])
})
it('only the latest click counts: a cord on its way to an earlier click goes in as one of the robot\'s own', () => {
  const {b, r} = make(), all = plugs(r), [left, right] = r.arms
  runTo(r, left, PHASE.CARRY)
  const earlier = freeOn(b, -1).at(-1)
  r.send(earlier)
  const latest = freeOn(b, 1).at(-1)
  r.send(latest)
  expect(r.wanted, 'the head is on the latest line').toBe(latest)
  until(r, latest)
  for (let i = 0; i < 240; i++) r.step(1 / 60)
  expect(b.lines.get(earlier).cord, 'the hand does not turn away from the earlier line').not.toBe(null)
  expect(all.filter(e => e.asked).map(e => e.line)).toEqual([latest])
})
