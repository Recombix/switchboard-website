import {expect, it, vi} from 'vitest'
import {createBoard} from '../../src/scene/board.js'
import {readFileSync} from 'node:fs'
import {createRobot, reach, PHASE, DUR, GLIDE, LEAD, HURRY, STAY} from '../../src/scene/robot.js'
import {seeded} from '../../src/scene/materials.js'
import {layout} from './fixture.js'

// Some tests try a click at every moment of a long run. They take a few seconds, and more when the computer does other work.
vi.setConfig({testTimeout: 60000})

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
it('refuses a line that holds a cord, an unknown line, and a side-bay line while it keeps to the centre', () => {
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

// ---------- the side bays ----------
const BAYS = ['PROJECTS', 'AGENTS', 'PULL REQUESTS']
const roaming = (random = () => 0.5) => {
  const l = layout(), b = createBoard(l)
  for (const c of l.cords) b.plug(c.id, c.line ?? b.free('AGENTS').find(id => sideOf(b, id) === c.side))
  const r = createRobot(b, l, {random}); r.roam(true)
  return {l, b, r}
}
/** Runs the robot for some seconds and calls `each` after every step. */
const run = (r, seconds, each, dt = 1 / 60) => { for (let i = 0, n = Math.round(seconds / dt); i < n; i++) { r.step(dt); each?.(i) } }
const holds = arm => Boolean(arm.job?.cord) && arm.phase > PHASE.REACH && arm.phase < PHASE.RETURN

/** The same start as main.js, with the layout that the page uses. */
const PAGE_LAYOUT = readFileSync('public/models/layout.json', 'utf8')
const asThePage = () => {
  const l = JSON.parse(PAGE_LAYOUT), random = seeded(5), b = createBoard(l), r = createRobot(b, l, {random})
  for (const c of l.cords) {
    if (c.line) { b.plug(c.id, c.line); continue }
    const free = b.free('AGENTS').filter(id => { const x = b.lines.get(id).p[0]; return Math.sign(x + .001 * c.side) === c.side && Math.abs(x) < 1.7 })
    b.plug(c.id, free[Math.floor(random() * free.length)])
  }
  r.roam(true)
  return {l, b, r}
}

it('the first nine seconds are the same as before the robot could leave the centre: the stills depend on them', () => {
  const {r} = asThePage()
  const seen = []; let frame = 0, still
  r.on(e => { if (e.type === 'plugged') seen.push([frame, e.cord, e.line]) })
  for (; frame < 540; frame++) { r.step(1 / 60); if (frame === 359) still = r.pose() }
  // recorded from the rules as they were before this change
  expect(seen).toEqual([[98, 'c1', 'AGENTS-13'], [152, 'c2', 'AGENTS-28'], [248, 'c3', 'AGENTS-23'], [302, 'c4', 'AGENTS-42'], [398, 'c5', 'AGENTS-48'], [452, 'c6', 'AGENTS-39']])
  expect(still.arms.map(a => [...a.wrist, ...a.elbow].map(v => +v.toFixed(9)))).toEqual([
    [-1.118847737, 2.983437483, 0.751518686, -1.492574997, 2.243843784, 1.151179911], [0.938610991, 1.512716862, 0.984334047, 1.346244285, 1.414668181, 1.803248911]])
  expect(still).toMatchObject({lean: 0.000013302012762379014, twist: -0.00002069201985258958, roll: 0, swing: 0, head: {yaw: 0.40132129484561896, pitch: 0.11968088946336448}})
  expect(r.place).toMatchObject({at: 'AGENTS', angle: 0, moving: false})
})
it('from the station of its bay the hand reaches every socket of the bay, with the plug seated and pulled out', () => {
  const {l, r} = roaming()
  for (const s of l.sockets) {
    const p = r.rail.toRobot(r.rail.stations.get(s.bay), s.p), i = p[0] < -1e-3 ? 0 : 1, sh = l.robot.shoulders[i], root = [sh[0], sh[1] + l.robot.hip, sh[2] + l.robot.seat[2]]
    for (const out of [0.28, 0.58]) expect(reach(root, [p[0], p[1], p[2] + out], l.robot.upper, l.robot.fore, l.robot.extend, i ? 1 : -1).gap, `${s.id}, ${out} from the panel`).toBeLessThan(1e-3)
  }
})
it('by itself the robot works at the centre, then at the left bay, the centre, the right bay, and the centre again', () => {
  const {r} = roaming(), order = []
  r.on(e => { if (e.type === 'plugged' && order.at(-1) !== e.bay) order.push(e.bay) })
  run(r, 34)
  expect(order.slice(0, 5)).toEqual(['AGENTS', 'PROJECTS', 'AGENTS', 'PULL REQUESTS', 'AGENTS'])
})
it('the first trip starts after the still\'s frame, and a glide to the next bay lasts 0.9 seconds', () => {
  const {r} = roaming(); let from = null, to = null
  run(r, 12, i => { if (r.place.moving && from === null) from = (i + 1) / 60; if (from !== null && to === null && !r.place.moving) to = (i + 1) / 60 })
  expect(from).toBeGreaterThan(STAY.first)
  expect(from).toBeLessThan(STAY.first + 1.7)                 // the hands finish first
  expect(to - from).toBeCloseTo(GLIDE[0] + GLIDE[1] * 0.47, 1)
  expect(r.place).toMatchObject({at: 'PROJECTS', angle: -0.47, moving: false})
})
it('kept at the centre, the robot never leaves it', () => {
  const {b, r} = make(), bays = new Set()
  r.on(e => { if (e.type === 'plugged') bays.add(e.bay) })
  run(r, 60, () => expect(r.place).toMatchObject({at: 'AGENTS', angle: 0, moving: false}))
  expect([...bays]).toEqual(['AGENTS'])
  expect(r.send(b.free('PROJECTS')[0])).toBe(false)
  expect(r.pose()).toMatchObject({swing: 0, roll: 0})
})
it('after a glide the two arms do not start together', () => {
  const {r} = roaming(), at = []; let frame = 0
  r.on(e => { if (e.type === 'plugged' && e.bay === 'PROJECTS') at.push(frame) })
  run(r, 16, i => { frame = i })
  expect(at.length).toBeGreaterThan(1)
  expect((at[1] - at[0]) / 60).toBeGreaterThan(0.5)
})
it('names what a plug means on each bay', () => {
  const {r} = roaming(), first = {}
  r.on(e => { if (e.type === 'plugged') first[e.bay] ??= e })
  run(r, 30)
  const n = e => Number(e.line.slice(-2))
  expect(first.AGENTS).toMatchObject({title: 'Claude Code', text: 'Fix the login test', said: `Claude Code started Fix the login test on line ${n(first.AGENTS)}`})
  expect(first.PROJECTS).toMatchObject({title: 'web-app', text: 'Project opened', said: `Project web-app opened on line ${n(first.PROJECTS)} of the Projects panel`})
  expect(first['PULL REQUESTS']).toMatchObject({title: 'PR #482', text: 'Opened', said: `Pull request 482, opened, on line ${n(first['PULL REQUESTS'])} of the Pull requests panel`})
})

// A click at any moment, on any bay: the cord is in the line within 2 seconds when the stool stands at the line's bay,
// and within 4 seconds in every other case.
for (const bay of BAYS) it(`a click on a line of ${bay} at any moment is plugged in inside the time limit`, () => {
  const worst = {here: 0, away: 0}
  for (let k = 0, t0 = 8.6; t0 < 40; t0 += 0.17, k++) {
    const {b, r} = roaming()
    run(r, t0)
    const free = b.free(bay), line = free[(k * 7) % free.length], place = r.place, here = !place.moving && place.at === bay
    expect(r.send(line), `the click at ${t0.toFixed(2)} s is taken`).toBe(true)
    const t = until(r, line, 1 / 60)
    expect(t, `a click at ${t0.toFixed(2)} s on ${line}, with the stool ${place.moving ? 'on its way to' : 'at'} ${place.at}`).toBeLessThanOrEqual(here ? 2 : 4)
    if (here) worst.here = Math.max(worst.here, t); else worst.away = Math.max(worst.away, t)
    expect(b.lines.get(line)).toMatchObject({lamp: 'lit', reservedBy: null})
  }
  console.log(`click to plug on ${bay}, the worst of ${Math.round((40 - 8.6) / 0.17)} moments: ${worst.here.toFixed(2)} s with the stool at the bay, ${worst.away.toFixed(2)} s with the stool elsewhere`)
  if (bay !== 'AGENTS') expect(worst.away, 'some clicks had to wait for the stool').toBeGreaterThan(2)
})
it('the worst click, from a pull at one side bay to a line of the other, takes 3.5 seconds', () => {
  const {b, r} = roaming()
  run(r, 9); for (let i = 0; i < 2000 && !(r.place.at === 'PROJECTS' && !r.place.moving); i++) r.step(1 / 120)
  runTo(r, r.arms[0], PHASE.PULL)
  const line = b.free('PULL REQUESTS')[0]
  expect(r.send(line)).toBe(true)
  const t = until(r, line)
  expect(t).toBeGreaterThan(3.3)
  expect(t).toBeLessThan((DUR[1] + DUR[2]) / HURRY + DUR[3] + GLIDE[0] + GLIDE[1] * 0.94 + DUR[0] - LEAD + DUR[1] + DUR[2] + DUR[3] + 0.06)
})
it('the head turns to a line of another bay within 0.1 seconds of the click', () => {
  for (const bay of ['PROJECTS', 'PULL REQUESTS']) {
    const {b, r} = roaming()
    run(r, 3)
    const line = b.free(bay)[5], before = r.pose().head.yaw
    expect(r.send(line)).toBe(true)
    expect(r.wanted).toBe(line)
    tenth(r)
    expect((r.pose().head.yaw - before) / (r.look(line) - before), `the part of the turn to ${line} that is done`).toBeGreaterThan(.4)
    while (!b.lines.get(line).cord) { expect(r.wanted, 'the head stays on the line until its plug is in').toBe(line); r.step(1 / 120) }
    expect(r.wanted).toBe(null)
  }
})
it('a click for the bay where the stool stands stops a trip that was about to start', () => {
  const {b, r} = roaming()
  run(r, STAY.first + 0.05)                                    // the robot wants to leave, and its hands finish first
  expect(r.place.moving).toBe(false)
  const line = freeOn(b, 1).at(-1)
  expect(r.send(line)).toBe(true)
  run(r, 2.4, () => expect(r.place).toMatchObject({at: 'AGENTS', moving: false}))
  expect(b.lines.get(line).cord).not.toBe(null)
})
it('a click for a third bay in the middle of a glide turns the stool there with no jump', () => {
  const {b, r} = roaming()
  run(r, 9); for (let i = 0; i < 2000 && !(r.place.moving && r.place.angle < -0.2); i++) r.step(1 / 120)
  expect(r.place).toMatchObject({at: 'PROJECTS', moving: true})
  const line = b.free('PULL REQUESTS')[3], before = r.place.angle
  r.step(1 / 120)                                              // the pace of the stool just before the click
  let last = r.place.angle, pace = last - before, jump = 0, t = 0, jolt = 0
  expect(Math.abs(pace)).toBeGreaterThan(0.004)
  expect(r.send(line)).toBe(true)
  while (!b.lines.get(line).cord && t < 5) {
    r.step(1 / 120); t += 1 / 120
    const d = r.place.angle - last
    jump = Math.max(jump, Math.abs(d)); jolt = Math.max(jolt, Math.abs(d - pace)); pace = d; last = r.place.angle
  }
  expect(jump, 'the largest change of the angle in one step').toBeLessThan(0.012)
  expect(jolt, 'the stool keeps its speed when the goal changes: the largest change of a step from the step before').toBeLessThan(0.0015)
  expect(t).toBeLessThan(4)
  expect(r.place).toMatchObject({at: 'PULL REQUESTS', angle: 0.47, moving: false})
})
it('when the side bays go out of the picture, the robot comes back to the centre and stays', () => {
  const {b, r} = roaming()
  run(r, 9); for (let i = 0; i < 2000 && !(r.place.at === 'PROJECTS' && !r.place.moving); i++) r.step(1 / 120)
  run(r, 0.8)                                                  // it works there
  r.roam(false)
  expect(r.send(b.free('PROJECTS')[0])).toBe(false)
  run(r, 4)
  expect(r.place).toMatchObject({at: 'AGENTS', angle: 0, moving: false})
  run(r, 30, () => expect(r.place).toMatchObject({at: 'AGENTS', angle: 0, moving: false}))
  expect(r.pose().cords.size).toBe(14)
})
it('a line that was asked for on a side bay is dropped when the side bays go out of the picture', () => {
  const {b, r} = roaming()
  run(r, 3)
  const line = b.free('PULL REQUESTS')[0]
  r.send(line); run(r, 0.3); r.roam(false)
  run(r, 6)
  expect(r.wanted).toBe(null)
  expect(b.lines.get(line)).toMatchObject({cord: null, reservedBy: null})
  expect(r.place).toMatchObject({at: 'AGENTS', angle: 0, moving: false})
})
it('runs for ten minutes with clicks on every bay: no plug is in a hand while the stool moves, and no cord or line is lost', () => {
  const pick = seeded(3), {b, r} = roaming(seeded(9))
  let asked = null, plugged = 0, last = 0, trips = 0, was = false
  r.on(e => { if (e.type === 'plugged') plugged++ })
  run(r, 600, i => {
    if (i % 42 === 41) {                                        // a click every 0.7 seconds, on a free line of any bay
      const free = BAYS.flatMap(bay => b.free(bay)), line = free[Math.floor(pick() * free.length)]
      if (r.send(line)) asked = line
    }
    const pose = r.pose(), place = r.place
    if (place.moving && !was) trips++
    was = place.moving
    expect(pose.cords.size, 'every cord is in a line or in a hand').toBe(14)
    if (place.moving) expect([...pose.cords.values()].some(c => c.held), 'a plug is in a hand while the stool moves').toBe(false)
    r.arms.forEach((arm, k) => { if (holds(arm)) expect(pose.arms[k].gap, 'the hand is on its plug').toBeLessThan(1e-3) })
    expect(Math.abs(place.angle - last), 'the stool does not jump').toBeLessThan(0.03)
    last = place.angle
    const reserved = [...b.lines.values()].filter(l => l.reservedBy).map(l => l.id).sort()
    expect(reserved).toEqual(r.arms.filter(a => a.job?.cord && a.phase < PHASE.RETURN).map(a => a.job.line).sort())
    for (const c of b.cords.values()) if (c.line) expect(b.lines.get(c.line).bay, `${c.id} stays on its own bay`).toBe(c.bay)
  })
  expect(trips).toBeGreaterThan(100)
  expect(plugged).toBeGreaterThan(200)
  run(r, 6)                                                    // the last click gets its cord
  expect(b.lines.get(asked).cord).not.toBe(null)
})

// ---------- found by the reader of the plan ----------
it('three quick clicks, the last for the other arm at the bay where the stool stands again: its cord is in within 2 seconds', () => {
  let worst = 0, tried = 0
  for (let start = 60; start < 540; start += 5) for (const gap1 of [3, 6, 12, 20]) for (const gap2 of [20, 28, 36, 44]) {
    const {b, r} = asThePage(), x = id => b.lines.get(id).p[0], go = n => { for (let i = 0; i < n; i++) r.step(1 / 60) }
    go(start)
    if (!r.send(b.free('PROJECTS')[3])) continue                // 1: a line of another bay
    go(gap1)
    if (!r.send(b.free('AGENTS').find(id => x(id) < 0))) continue   // 2: back, for the left arm
    go(gap2)
    if (r.place.moving || r.place.at !== 'AGENTS') continue       // 3: for the right arm, when the stool stands again
    const right = b.free('AGENTS').filter(id => x(id) > 0).at(-1)
    if (!r.send(right)) continue
    tried++; worst = Math.max(worst, until(r, right, 1 / 60))
  }
  expect(tried).toBeGreaterThan(200)
  expect(worst, 'the slowest third click').toBeLessThanOrEqual(2)
})
it('the middle column of a side bay goes to the right arm, with the layout of the page and with the fixture', () => {
  for (const start of [asThePage, roaming]) for (const bay of ['PROJECTS', 'PULL REQUESTS']) {
    const {b, r} = start(), line = `${bay}-18`, sides = []
    expect(b.lines.get(line)).toMatchObject({row: 2, col: 3})
    r.on(e => { if (e.type === 'plugged' && e.line === line) sides.push(e.side) })
    expect(r.send(line)).toBe(true)
    run(r, 4)
    expect(sides, `${line}, ${start.name}`).toEqual([1])
  }
})
it('when the side bays go out of the picture, the robot is back at the centre within 1.75 seconds: its hands hurry', () => {
  let worst = 0
  for (let t0 = 9; t0 < 40; t0 += 0.11) {
    const {b, r} = roaming()
    run(r, t0)
    if (r.place.at === 'AGENTS' && !r.place.moving) continue
    r.roam(false)
    let t = 0
    while ((r.place.at !== 'AGENTS' || r.place.moving) && t < 5) { r.step(1 / 60); t += 1 / 60; expect(r.pose().cords.size).toBe(14) }
    worst = Math.max(worst, t)
    expect(t, `the side bays went out of the picture ${t0.toFixed(2)} s in`).toBeLessThanOrEqual((DUR[1] + DUR[2]) / HURRY + DUR[3] + GLIDE[0] + GLIDE[1] * 0.47 + 0.06)
    run(r, 3, () => expect(r.place).toMatchObject({at: 'AGENTS', angle: 0, moving: false}))
    expect([...b.lines.values()].filter(l => l.reservedBy && !r.arms.some(a => a.job?.line === l.id)), 'no line is left reserved').toEqual([])
  }
  expect(worst).toBeGreaterThan(1.2)
  console.log(`back at the centre after at most ${worst.toFixed(2)} s`)
})

// ---------- found by the reader of the change ----------
const atBay = (r, b, bay) => { r.send(b.free(bay)[5]); for (let i = 0; i < 2000 && !(r.place.at === bay && !r.place.moving); i++) r.step(1 / 120) }
const events = r => { const seen = []; r.on(e => seen.push(e)); return seen }

it('a click on a centre line is kept when the side bays go out of the picture before the stool has left a side bay', () => {
  for (let wait = 0; wait < 0.85; wait += 0.05) {
    const {b, r} = roaming()
    atBay(r, b, 'PROJECTS'); runTo(r, r.arms[0], PHASE.PULL)   // a hand holds a plug: the stool cannot go yet
    const line = freeOn(b, 1).at(-1)
    expect(r.send(line)).toBe(true)
    run(r, wait)
    r.roam(false)
    expect(until(r, line, 1 / 60), `the side bays went out of the picture ${wait.toFixed(2)} s after the click`).toBeLessThan(4)
    expect(b.lines.get(line).cord).not.toBe(null)
    expect(r.place).toMatchObject({at: 'AGENTS', angle: 0, moving: false})
  }
})
it('a side line that waits for the stool is dropped when the side bays go out of the picture, and the robot does not leave', () => {
  const {b, r} = roaming(), seen = events(r)
  runTo(r, r.arms[0], PHASE.PULL)                               // the stool stands at the centre, and a hand holds a plug
  const line = b.free('PULL REQUESTS')[4]
  expect(r.send(line)).toBe(true)
  r.roam(false)
  expect(seen.filter(e => e.type === 'dropped')).toEqual([{type: 'dropped', line}])
  expect(r.wanted).toBe(null)
  run(r, 12, () => expect(r.place).toMatchObject({at: 'AGENTS', angle: 0, moving: false}))
  expect(b.lines.get(line)).toMatchObject({cord: null, reservedBy: null})
})
it('tells the page of a dropped line in each state: on the way, waiting on an arm, and reached for', () => {
  // on the way: the stool glides to the bay of the line
  let {b, r} = roaming(), seen = events(r), line = b.free('PROJECTS')[7]
  run(r, 3); r.send(line); run(r, 0.3)
  expect(r.place).toMatchObject({at: 'PROJECTS', moving: true})
  r.roam(false)
  expect(seen.filter(e => e.type === 'dropped')).toEqual([{type: 'dropped', line}])
  // reached for: the arm is on its way to a plug for the line
  ;({b, r} = roaming()); seen = events(r)
  atBay(r, b, 'PROJECTS'); run(r, 1.5)
  line = b.free('PROJECTS').find(id => r.rail.toRobot(r.place.angle, b.lines.get(id).p)[0] > 0.3)
  for (let i = 0; i < 2000 && !(r.arms[1].job && r.arms[1].phase === PHASE.REACH && r.arms[1].t < 0.2); i++) r.step(1 / 120)
  expect(r.send(line)).toBe(true)
  expect(r.arms[1]).toMatchObject({phase: PHASE.REACH, job: {line, asked: true}})
  r.roam(false)
  expect(seen.filter(e => e.type === 'dropped')).toEqual([{type: 'dropped', line}])
  run(r, 5)
  expect(b.lines.get(line)).toMatchObject({cord: null, reservedBy: null})
  expect(r.pose().cords.size).toBe(14)
})
it('a plug for the visitor that is in the hand goes in, and is marked, when the side bays go out of the picture', () => {
  const {b, r} = roaming(), seen = events(r)
  atBay(r, b, 'PULL REQUESTS'); run(r, 1.5)
  const line = b.free('PULL REQUESTS').find(id => r.rail.toRobot(r.place.angle, b.lines.get(id).p)[0] > 0.3)
  expect(r.send(line)).toBe(true)
  runTo(r, r.arms[1], PHASE.CARRY)
  expect(r.arms[1].job).toMatchObject({line, asked: true})
  r.roam(false)
  run(r, 5)
  expect(seen.filter(e => e.type === 'dropped')).toEqual([])
  expect(seen.filter(e => e.type === 'plugged' && e.line === line)).toMatchObject([{asked: true, bay: 'PULL REQUESTS'}])
  expect(r.place).toMatchObject({at: 'AGENTS', angle: 0, moving: false})
})
it('at a side bay everything is given turned: a plug in a hand is in the room where the turned hand is', () => {
  for (const bay of ['PROJECTS', 'PULL REQUESTS']) {
    const {l, b, r} = roaming(), angle = r.rail.stations.get(bay), arm = r.arms[1]
    atBay(r, b, bay); run(r, 1.2); runTo(r, arm, PHASE.CARRY); run(r, 0.2)
    const pose = r.pose(), plug = pose.cords.get(arm.job.cord), own = arm.hand.map((v, i) => v - l.robot.grip[i]), room = r.rail.toRoom(angle, own)
    expect(pose.swing, 'the view turns the robot by this').toBe(angle)
    expect(plug.held).toBe(true)
    plug.p.forEach((v, i) => expect(v).toBeCloseTo(room[i], 9))
    expect(plug.q).toEqual(r.rail.quat(angle))
    expect(Math.hypot(plug.p[0] - own[0], plug.p[2] - own[2]), 'and not where a robot at the centre would hold it').toBeGreaterThan(2)
    // the plug is in front of the bay's panel, a little off it: on the bay's own side of the room
    expect(Math.sign(plug.p[0])).toBe(bay === 'PROJECTS' ? -1 : 1)
  }
})
it('at a side bay the head turns to a line as the robot sees it, and not as the room does', () => {
  for (const bay of ['PROJECTS', 'PULL REQUESTS']) for (const far of [-1, 1]) {
    const {b, r} = roaming()
    atBay(r, b, bay); run(r, 1.5)
    // a line far to one side of the robot. In the room every line of the left bay is on the left.
    const seenAt = id => r.rail.toRobot(r.place.angle, b.lines.get(id).p)[0]
    const line = b.free(bay).filter(id => seenAt(id) * far > 0.9).at(-1), want = Math.max(-0.6, Math.min(0.6, -seenAt(line) * 0.34))
    expect(Math.sign(want)).toBe(-far)
    expect(r.send(line)).toBe(true)
    run(r, 0.5)
    const pose = r.pose()
    expect(pose.head.yaw + pose.twist, `the head's turn to ${line}`).toBeCloseTo(want, 1)
  }
})
