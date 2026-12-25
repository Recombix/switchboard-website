// What the robot does: which cord each arm moves, where each hand is, where the stool is, and how a click changes that.
// It has no drawing code. Positions are [x, y, z] in the scene's units. The arms work in the robot's own frame: that is
// the room while the stool is in front of the AGENTS bay, which faces +z. rail.js turns points between the two.
import {createRail} from './rail.js'

export const PHASE = {REACH: 0, PULL: 1, CARRY: 2, PUSH: 3, RETURN: 4}
// Seconds for each phase. The worst click arrives as a push starts and waits for it:
// 0.2 + 0.5 + 0.22 + 0.72 + 0.2 = 1.84 seconds, inside the 2 second limit.
export const DUR = [0.5, 0.22, 0.72, 0.2, 0.85]
export const AGENTS = ['Claude Code', 'Codex', 'OpenCode']
export const JOBS = ['Fix the login test', 'Add dark mode', 'Upgrade to Node 26', 'Review PR #471', 'Speed up the build', 'Write the docs']
export const PROJECTS = ['web-app', 'api', 'ios-app', 'docs', 'design-system', 'billing']
export const PULL_STATES = ['Opened', 'Checks passed', 'Merged']

// The stool glides from bay to bay. A glide lasts GLIDE[0] + GLIDE[1] * the angle: 0.9 seconds to the next bay and
// 1.35 seconds from side to side. An arm starts to reach LEAD seconds before the stool stops. When the visitor asks for
// a line of another bay, a hand that holds a plug finishes HURRY times faster. The worst such click arrives as a pull
// starts at one side bay, for a line of the other: (0.22 + 0.72) / 1.6 + 0.2 to free the hand, 1.35 to glide, and
// 0.2 + 0.22 + 0.72 + 0.2 after the stool stops = 3.48 seconds, inside the 4 second limit.
export const GLIDE = [0.45, 0.96], LEAD = 0.3, HURRY = 1.6
const APART = 0.75           // after a glide the second arm starts this long after the first
// How long the robot works at a bay by itself: before its first trip, at the centre, at a side bay, and at least this
// long after the visitor asked for a line there. The first trip starts after the still's frame (6 seconds).
export const STAY = {first: 9.5, centre: 7, side: 4.2, asked: 2.5}
const HOME = 'AGENTS'
const ROLL = 0.12           // how far the body leans against a change of the stool's speed

const PULL_OUT = 0.3        // how far a plug comes out of the board before it travels
const SEATED = 0.04         // a seated plug's tip sits this far in front of the socket
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k]
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = a => Math.hypot(a[0], a[1], a[2])
const unit = a => mul(a, 1 / (len(a) || 1))
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x))
const ease = t => t * t * (3 - 2 * t)

/**
 * Two bones and a forearm that extends. Returns where the elbow and the wrist are,
 * how far the forearm extends, and `gap`: the distance by which the hand misses the target.
 */
export function reach(root, target, upper, fore, extend, side) {
  const d = sub(target, root), dist = len(d), dir = unit(d)
  const ext = clamp(dist - (upper + fore - 0.04), 0, extend), f = fore + ext
  const L = Math.min(dist, upper + f - 0.004)
  const along = (upper * upper - f * f + L * L) / (2 * L || 1), out = Math.sqrt(Math.max(0, upper * upper - along * along))
  let pole = [side * 0.8, -0.85, 0.25]
  pole = unit(sub(pole, mul(dir, dot(pole, dir))))          // the elbow points down and outward
  return {elbow: add(add(root, mul(dir, along)), mul(pole, out)), wrist: add(root, mul(dir, L)), ext, gap: dist - L}
}

/**
 * @param board the board's state (createBoard)
 * @param layout the layout the board was made from
 * @param {{random?: () => number}} [options] a random source, so that tests and stills repeat
 */
export function createRobot(board, layout, {random = Math.random} = {}) {
  const R = layout.robot, GRIP = R.grip, listeners = [], rail = createRail(layout)
  const bays = new Map(layout.bays.map(b => [b.name, b])), sides = layout.bays.filter(b => b.name !== HOME).map(b => b.name)
  // Each line as the robot sees it from the station of the line's own bay: the side of the body that it is on gives the arm.
  // The middle column is at 0 but for the rounding of the layout, and goes to the right arm: columns are 0.4 apart or more.
  const own = new Map([...board.lines.values()].map(l => [l.id, rail.toRobot(rail.stations.get(l.bay), l.p)]))
  const sideOf = id => own.get(id)[0] < -1e-3 ? -1 : 1
  const number = id => Number(id.slice(-2))
  // where the stool is: the bay that it is at or glides to, its angle on the path, and what it will do next
  const place = {at: HOME, angle: 0, speed: 0, glide: null, goal: null, stay: STAY.first, roam: false, trips: 0, lag: 0, roll: 0}
  /** A line in the robot's frame, where the stool is now. */
  const here = id => rail.toRobot(place.angle, board.lines.get(id).p)
  const seatOf = id => add(here(id), [0, 0, SEATED])
  const rest = side => [side * 0.95, 1.5, 1.0]
  const root0 = i => [R.shoulders[i][0], R.shoulders[i][1] + R.hip, R.shoulders[i][2] + R.seat[2]]
  const carried = new Map()                                  // cord id -> the position of a plug that is out of the board, in the robot's frame
  const body = {lean: 0, twist: 0, yaw: 0, pitch: 0}
  const done = new Map(layout.bays.map(b => [b.name, 0]))    // the plugs so far, for each bay

  const arms = [-1, 1].map((side, index) => ({
    side, index, phase: PHASE.REACH, t: 0, delay: index * 0.9, hold: 0, turn: -1,
    job: null, waiting: null, hand: rest(side), from: rest(side), start: null,
  }))

  function finish(arm) { arm.job = null; arm.start = null; arm.phase = PHASE.REACH; arm.t = 0 }

  /** An arm that reaches for a plug lets it be, and its hand goes back with nothing in it. */
  function retreat(arm) {
    board.release(arm.job.line)
    arm.job = {cord: null, line: null, asked: false}; arm.from = arm.hand.slice(); arm.phase = PHASE.RETURN; arm.t = 0
  }

  function begin(arm) {
    const bay = place.at, mine = [...board.cords.values()].filter(c => c.bay === bay && c.side === arm.side && c.line)
    if (!mine.length) return
    let line = arm.waiting, asked = true
    arm.waiting = null
    if (!line || !board.free(bay).includes(line)) {
      const free = board.free(bay).filter(id => sideOf(id) === arm.side && Math.abs(own.get(id)[0]) < 2.2)
      line = free[Math.floor(random() * free.length)]; asked = false
    }
    if (!line) return
    const cord = mine[arm.turn = (arm.turn + 1) % mine.length]
    board.reserve(line, cord.id)
    arm.job = {cord: cord.id, line, asked}; arm.from = arm.hand.slice(); arm.phase = PHASE.REACH; arm.t = 0
  }

  /** What a plug in a line means: the words for the card and for a screen reader. */
  function words(line) {
    const bay = board.lines.get(line).bay, n = done.get(bay), at = number(line)
    done.set(bay, n + 1)
    if (bay === 'PROJECTS') {
      const name = PROJECTS[n % PROJECTS.length]
      return {title: name, text: 'Project opened', said: `Project ${name} opened on line ${at} of the Projects panel`}
    }
    if (bay === 'PULL REQUESTS') {
      const pull = 482 + 3 * n, state = PULL_STATES[n % PULL_STATES.length]
      return {title: `PR #${pull}`, text: state, said: `Pull request ${pull}, ${state.toLowerCase()}, on line ${at} of the Pull requests panel`}
    }
    const agent = AGENTS[n % AGENTS.length], job = JOBS[n % JOBS.length]
    return {agent, job, title: agent, text: job, said: `${agent} started ${job} on line ${at}`}
  }

  // what happens at the moment a phase starts
  function enter(arm) {
    const {cord, line, asked} = arm.job
    if (arm.phase === PHASE.PULL) { arm.start = seatOf(board.cords.get(cord).line); board.unplug(cord); carried.set(cord, arm.start.slice()) }
    if (arm.phase === PHASE.CARRY) arm.start = carried.get(cord).slice()
    if (arm.phase === PHASE.RETURN) {
      board.plug(cord, line); carried.delete(cord); arm.from = arm.hand.slice()
      const event = {type: 'plugged', cord, line, bay: board.lines.get(line).bay, side: arm.side, asked, ...words(line)}
      for (const fn of listeners) fn(event)
      if (arm.waiting) finish(arm)                           // a click is waiting: do not go back to rest first
    }
  }

  function move(arm) {
    const {cord, line} = arm.job, k = ease(Math.min(1, arm.t / DUR[arm.phase])), arc = Math.sin(k * Math.PI)
    if (arm.phase === PHASE.REACH) {
      arm.hand = add(mix(arm.from, add(seatOf(board.cords.get(cord).line), GRIP), k), [0, 0, arc * 0.18])
    } else if (arm.phase === PHASE.RETURN) {
      arm.hand = mix(arm.from, rest(arm.side), k)
    } else {
      const at = seatOf(line)
      let p
      if (arm.phase === PHASE.PULL) p = add(arm.start, [0, 0, k * PULL_OUT])
      else if (arm.phase === PHASE.CARRY) p = add(mix(arm.start, add(at, [0, 0, PULL_OUT]), k), [0, -arc * 0.12, arc * 0.18])
      else p = add(at, [0, 0, PULL_OUT * (1 - k)])
      carried.set(cord, p); arm.hand = add(p, GRIP)
    }
  }

  /** A hand holds a plug, or is on its way to one that it will take. */
  const busy = () => arms.some(a => a.job?.cord && a.phase < PHASE.RETURN)
  /** An arm can start a job: the stool has no other bay to go to, and it stands or is about to stop. */
  const ready = () => !place.goal && (!place.glide || place.glide.dur - place.glide.t <= LEAD)

  /** The stool starts for the bay of its goal. A line that the visitor asked for goes to the arm on its side. */
  function depart() {
    const {bay, line} = place.goal, to = rail.stations.get(bay)
    place.goal = null; place.at = bay
    for (const arm of arms) if (arm.waiting && board.lines.get(arm.waiting).bay !== bay) arm.waiting = null
    if (place.glide || Math.abs(to - place.angle) > 1e-9) {
      place.glide = {from: place.angle, v0: place.speed, to, dur: GLIDE[0] + GLIDE[1] * Math.abs(to - place.angle), t: 0}
    }
    // the arms do not start together at the new bay: the arm with the visitor's line goes first, or else the left arm
    const first = line ? arms[sideOf(line) < 0 ? 0 : 1] : arms[0]
    for (const arm of arms) arm.hold = arm === first ? 0 : APART
    if (line) { first.waiting = line; first.delay = 0 }
  }

  // where the stool goes, and when
  function travel(dt) {
    const p = place
    if (!p.glide && !p.goal) {
      if (p.at !== HOME && !p.roam) p.goal = {bay: HOME}
      else if ((p.stay -= dt) <= 0) {
        if (p.at !== HOME) p.goal = {bay: HOME}
        else if (p.roam && sides.length) p.goal = {bay: sides[p.trips++ % sides.length]}
      }
    }
    if (p.goal && !busy()) depart()
    if (p.glide) {
      // A cubic from where the stool is, at the speed that it has, to the station, at rest:
      // a new goal in the middle of a glide makes no jump.
      const g = p.glide; g.t = Math.min(g.dur, g.t + dt)
      const s = g.t / g.dur, d = g.to - g.from, m = g.v0 * g.dur
      p.angle = g.from + d * s * s * (3 - 2 * s) + m * s * (1 - s) * (1 - s)
      p.speed = (d * 6 * s * (1 - s) + m * (3 * s * s - 4 * s + 1)) / g.dur
      if (g.t >= g.dur) { p.angle = g.to; p.speed = 0; p.glide = null; p.stay = p.at === HOME ? STAY.centre : STAY.side }
    }
    p.lag += (p.speed - p.lag) * (1 - Math.exp(-dt * 6)); p.roll = clamp((p.speed - p.lag) * ROLL, -0.09, 0.09)
  }

  function step(dt) {
    travel(dt)
    for (const arm of arms) {
      if (arm.delay > 0) { arm.delay -= dt; continue }
      if (arm.waiting && arm.job && arm.phase === PHASE.RETURN && ready()) finish(arm)   // a line waits: do not go back to rest first
      if (!arm.job && ready()) { if (arm.hold > 0) arm.hold -= dt; else begin(arm) }
      if (!arm.job) continue
      // a hand that holds a plug hurries when the visitor waits for the robot at another bay
      arm.t += dt * (place.goal?.asked && (arm.phase === PHASE.PULL || arm.phase === PHASE.CARRY) ? HURRY : 1)
      while (arm.job && arm.t >= DUR[arm.phase]) {           // the time left over goes to the next phase
        arm.t -= DUR[arm.phase]
        if (arm.phase === PHASE.RETURN) { finish(arm); break }
        arm.phase++
        enter(arm)
      }
      if (arm.job) move(arm)
    }
    // The body leans and turns toward the far lines. The head follows the hand that works; when the visitor asks
    // for a line, the head turns to that line at once, and stays on it until its plug is in. On a trip of its own
    // the robot looks at the bay that it glides to.
    const need = arms.map((a, i) => Math.max(0, len(sub(a.hand, root0(i))) - (R.upper + R.fore - 0.1)))
    const f = 1 - Math.exp(-dt * 5), act = arms.find(a => a.job && a.phase > PHASE.REACH && a.phase < PHASE.RETURN) || arms[0]
    const want = wanted(), ahead = !want && place.glide ? bays.get(place.at) : null
    const at = want ? here(want) : ahead ? rail.toRobot(place.angle, [ahead.p[0], 2.5, ahead.p[2]]) : act.hand, g = want ? 1 - Math.exp(-dt * 9) : f
    body.lean += (clamp(Math.max(...need) * 0.45, 0, 0.2) - body.lean) * f
    body.twist += (clamp((need[1] - need[0]) * 0.7, -0.32, 0.32) - body.twist) * f
    body.yaw += (headYaw(at) - body.twist - body.yaw) * g
    body.pitch += (headPitch(at) + body.lean - body.pitch) * g
  }

  // where the head must turn to look at a point, in the robot's frame
  const headYaw = p => clamp(-p[0] * 0.34, -0.6, 0.6), headPitch = p => clamp((p[1] - 2.5) * 0.28, -0.2, 0.3)

  /**
   * The line that the visitor asked for and that has no plug yet. A line of another bay is looked at from the click on.
   * A line that waits for a push to end is not looked at before the push ends.
   */
  function wanted() {
    if (place.goal?.line) return place.goal.line
    for (const arm of arms) {
      if (arm.job?.asked && arm.phase < PHASE.RETURN) return arm.job.line
      if (arm.waiting && (!arm.job || arm.phase === PHASE.RETURN)) return arm.waiting
    }
    return null
  }

  /**
   * The visitor waits for the robot at another bay: the hands get free, and then the stool goes. An arm that reaches
   * for a plug lets it be, and a hand that holds a plug finishes faster (see step).
   * `newer` says that a newer click is the cause: a plug in a hand then goes in as one of the robot's own.
   */
  function leave(bay, line, newer) {
    for (const arm of arms) {
      arm.waiting = null
      if (!arm.job) continue
      if (newer) arm.job.asked = false
      if (arm.job.cord && arm.phase === PHASE.REACH) retreat(arm)
    }
    place.goal = {bay, line, asked: true}
  }

  /** The visitor asks for a line of a bay that the stool is not at. */
  function away(line) {
    if (line.reservedBy) return false
    leave(line.bay, line.id, true)
    return true
  }

  /**
   * Asks for a line. The arm on the line's side takes it: the left arm when the line is left of the middle of its
   * bay, else the right. For a line of another bay the stool glides there first.
   * Only the latest line that was asked for counts: a line that still waits on the other arm is dropped, and a cord
   * that is on its way to an earlier line goes in there as one of the robot's own.
   * Returns false when the line cannot take a cord, and for a line of a side bay while the robot keeps to the centre.
   */
  function send(lineId) {
    const line = board.lines.get(lineId)
    if (!line || line.cord || (line.bay !== HOME && !place.roam)) return false
    if (line.bay !== place.at) return away(line)
    const arm = arms[sideOf(lineId) < 0 ? 0 : 1], other = arms[1 - arm.index]
    if (line.reservedBy && arm.job?.line !== lineId) return false
    place.goal = null; place.stay = Math.max(place.stay, STAY.asked)      // the robot stays here for it
    other.waiting = null
    if (other.job) other.job.asked = false
    if (arm.job && arm.job.line === lineId) { arm.job.asked = true; arm.waiting = null; return true }
    if (!arm.job || arm.phase === PHASE.PUSH) { arm.waiting = lineId; arm.delay = arm.hold = 0; return true }   // only the latest click waits
    if (arm.phase === PHASE.RETURN) { arm.waiting = lineId; arm.hold = 0; if (ready()) finish(arm); return true }
    board.release(arm.job.line); board.reserve(lineId, arm.job.cord); arm.job.line = lineId; arm.job.asked = true; arm.waiting = null
    if (arm.phase === PHASE.CARRY) { arm.start = carried.get(arm.job.cord).slice(); arm.t = 0 }
    return true
  }

  /**
   * Lets the robot go to the side bays, or keeps it at the centre. The page turns this on while the side bays are in
   * the picture. When it goes off, the visitor has moved in to the centre bay, and the robot comes back as fast as for
   * a click there. A line of the centre bay that waits for the stool is kept. A plug for the visitor that is in a hand
   * goes in first. A line of a side bay that has no plug in a hand yet is dropped, and a 'dropped' event names it.
   */
  function roam(on) {
    if (Boolean(on) === place.roam) return
    place.roam = Boolean(on)
    if (on) { place.stay = Math.max(place.stay, 3); return }
    const waits = place.goal?.line, kept = waits && board.lines.get(waits).bay === HOME ? waits : undefined
    const lost = [waits]
    if (place.at !== HOME) {
      for (const arm of arms) lost.push(arm.waiting, arm.job?.asked && arm.phase === PHASE.REACH ? arm.job.line : null)
      leave(HOME, kept, false)
    } else place.goal = null                                   // a trip to a side bay that has not started
    for (const line of lost) if (line && line !== kept) for (const fn of listeners) fn({type: 'dropped', line})
  }

  /** Where everything is now, for the view to draw. Plugs are in the room; the arms are in the robot's frame. */
  function pose() {
    const a = -body.lean, b = body.twist, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cr = Math.cos(place.roll), sr = Math.sin(place.roll)
    const cords = new Map(), turn = rail.quat(place.angle)
    for (const c of board.cords.values()) {
      if (carried.has(c.id)) cords.set(c.id, {p: rail.toRoom(place.angle, carried.get(c.id)), q: turn, held: true})
      else if (c.line) cords.set(c.id, {p: add(board.lines.get(c.line).p, rotate(board.lines.get(c.line).q, [0, 0, SEATED])), q: board.lines.get(c.line).q})
    }
    return {
      arms: arms.map((arm, i) => {
        const [x0, y0, z] = R.shoulders[i], x = x0 * cr - y0 * sr, y = x0 * sr + y0 * cr      // roll, then turn, then lean
        const x1 = x * cb + z * sb, z1 = -x * sb + z * cb
        const root = [R.seat[0] + x1, R.hip + y * ca - z1 * sa, R.seat[2] + y * sa + z1 * ca]
        return {root, ...reach(root, arm.hand, R.upper, R.fore, R.extend, arm.side)}
      }),
      cords, lean: body.lean, twist: body.twist, roll: place.roll, swing: place.angle, head: {yaw: body.yaw, pitch: body.pitch},
    }
  }

  return {
    arms, send, step, pose, roam, rail, on: fn => { listeners.push(fn) },
    /** The line that the head is turned to because the visitor asked for it, or null. */
    get wanted() { return wanted() },
    /** Where the stool is: the bay that it is at or glides to, its angle on the path, whether it moves, and whether it may go to the side bays. */
    get place() { return {at: place.at, angle: place.angle, moving: Boolean(place.glide), roams: place.roam} },
    /** The yaw of the head, in the body, that looks at a line from where the stool is now. */
    look: lineId => headYaw(here(lineId)) - body.twist,
  }
}

function rotate(q, v) {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0])
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]
}
