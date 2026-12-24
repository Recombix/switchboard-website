// What the robot does: which cord each arm moves, where each hand is, and how a click changes that.
// It has no drawing code. Positions are [x, y, z] in the scene's units; the AGENTS bay faces +z.

export const PHASE = {REACH: 0, PULL: 1, CARRY: 2, PUSH: 3, RETURN: 4}
// Seconds for each phase. The worst click arrives as a push starts and waits for it:
// 0.2 + 0.5 + 0.22 + 0.72 + 0.2 = 1.84 seconds, inside the 2 second limit.
export const DUR = [0.5, 0.22, 0.72, 0.2, 0.85]
export const AGENTS = ['Claude Code', 'Codex', 'OpenCode']
export const JOBS = ['Fix the login test', 'Add dark mode', 'Upgrade to Node 26', 'Review PR #471', 'Speed up the build', 'Write the docs']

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
  const R = layout.robot, GRIP = R.grip, listeners = []
  const sideOf = id => board.lines.get(id).p[0] < 0 ? -1 : 1
  const seatOf = id => add(board.lines.get(id).p, [0, 0, SEATED])
  const rest = side => [side * 0.95, 1.5, 1.0]
  const root0 = i => [R.shoulders[i][0], R.shoulders[i][1] + R.hip, R.shoulders[i][2] + R.seat[2]]
  const carried = new Map()                                  // cord id -> the position of a plug that is out of the board
  const body = {lean: 0, twist: 0, yaw: 0, pitch: 0}
  let done = 0

  const arms = [-1, 1].map((side, index) => ({
    side, index, phase: PHASE.REACH, t: 0, delay: index * 0.9, turn: -1,
    job: null, waiting: null, hand: rest(side), from: rest(side), start: null,
  }))

  function finish(arm) { arm.job = null; arm.start = null; arm.phase = PHASE.REACH; arm.t = 0 }

  function begin(arm) {
    const mine = [...board.cords.values()].filter(c => c.bay === 'AGENTS' && c.side === arm.side && c.line)
    if (!mine.length) return
    let line = arm.waiting, asked = true
    arm.waiting = null
    if (!line || !board.free('AGENTS').includes(line)) {
      const free = board.free('AGENTS').filter(id => sideOf(id) === arm.side && Math.abs(board.lines.get(id).p[0]) < 2.2)
      line = free[Math.floor(random() * free.length)]; asked = false
    }
    if (!line) return
    const cord = mine[arm.turn = (arm.turn + 1) % mine.length]
    board.reserve(line, cord.id)
    arm.job = {cord: cord.id, line, asked}; arm.from = arm.hand.slice(); arm.phase = PHASE.REACH; arm.t = 0
  }

  // what happens at the moment a phase starts
  function enter(arm) {
    const {cord, line, asked} = arm.job
    if (arm.phase === PHASE.PULL) { arm.start = seatOf(board.cords.get(cord).line); board.unplug(cord); carried.set(cord, arm.start.slice()) }
    if (arm.phase === PHASE.CARRY) arm.start = carried.get(cord).slice()
    if (arm.phase === PHASE.RETURN) {
      board.plug(cord, line); carried.delete(cord); arm.from = arm.hand.slice()
      const event = {type: 'plugged', cord, line, side: arm.side, asked, agent: AGENTS[done % AGENTS.length], job: JOBS[done % JOBS.length]}
      done++
      for (const fn of listeners) fn(event)
      if (arm.waiting) finish(arm)                           // a click is waiting: do not go back to rest first
    }
  }

  function move(arm) {
    const {cord, line} = arm.job, k = ease(Math.min(1, arm.t / DUR[arm.phase])), arc = Math.sin(k * Math.PI), at = seatOf(line)
    if (arm.phase === PHASE.REACH) {
      arm.hand = add(mix(arm.from, add(seatOf(board.cords.get(cord).line), GRIP), k), [0, 0, arc * 0.18])
    } else if (arm.phase === PHASE.RETURN) {
      arm.hand = mix(arm.from, rest(arm.side), k)
    } else {
      let p
      if (arm.phase === PHASE.PULL) p = add(arm.start, [0, 0, k * PULL_OUT])
      else if (arm.phase === PHASE.CARRY) p = add(mix(arm.start, add(at, [0, 0, PULL_OUT]), k), [0, -arc * 0.12, arc * 0.18])
      else p = add(at, [0, 0, PULL_OUT * (1 - k)])
      carried.set(cord, p); arm.hand = add(p, GRIP)
    }
  }

  function step(dt) {
    for (const arm of arms) {
      if (arm.delay > 0) { arm.delay -= dt; continue }
      if (!arm.job) begin(arm)
      if (!arm.job) continue
      arm.t += dt
      while (arm.job && arm.t >= DUR[arm.phase]) {           // the time left over goes to the next phase
        arm.t -= DUR[arm.phase]
        if (arm.phase === PHASE.RETURN) { finish(arm); break }
        arm.phase++
        enter(arm)
      }
      if (arm.job) move(arm)
    }
    // The body leans and turns toward the far lines. The head follows the hand that works; when the visitor asks
    // for a line, the head turns to that line at once, and stays on it until its plug is in.
    const need = arms.map((a, i) => Math.max(0, len(sub(a.hand, root0(i))) - (R.upper + R.fore - 0.1)))
    const f = 1 - Math.exp(-dt * 5), act = arms.find(a => a.job && a.phase > PHASE.REACH && a.phase < PHASE.RETURN) || arms[0]
    const want = wanted(), at = want ? board.lines.get(want).p : act.hand, g = want ? 1 - Math.exp(-dt * 9) : f
    body.lean += (clamp(Math.max(...need) * 0.45, 0, 0.2) - body.lean) * f
    body.twist += (clamp((need[1] - need[0]) * 0.7, -0.32, 0.32) - body.twist) * f
    body.yaw += (headYaw(at) - body.twist - body.yaw) * g
    body.pitch += (headPitch(at) + body.lean - body.pitch) * g
  }

  // where the head must turn to look at a point of the board
  const headYaw = p => clamp(-p[0] * 0.34, -0.6, 0.6), headPitch = p => clamp((p[1] - 2.5) * 0.28, -0.2, 0.3)

  /** The line that the visitor asked for and that has no plug yet. A line that waits for a push to end is not looked at before the push ends. */
  function wanted() {
    for (const arm of arms) {
      if (arm.job?.asked && arm.phase < PHASE.RETURN) return arm.job.line
      if (arm.waiting && !arm.job) return arm.waiting
    }
    return null
  }

  /**
   * Asks for a line. The arm on the line's side takes it: the left arm when x is below 0, else the right.
   * Only the latest line that was asked for counts: a line that still waits on the other arm is dropped, and a cord
   * that is on its way to an earlier line goes in there as one of the robot's own.
   * Returns false when the line cannot take a cord.
   */
  function send(lineId) {
    const line = board.lines.get(lineId)
    if (!line || line.bay !== 'AGENTS' || line.cord) return false
    const arm = arms[line.p[0] < 0 ? 0 : 1], other = arms[1 - arm.index]
    if (line.reservedBy && arm.job?.line !== lineId) return false
    other.waiting = null
    if (other.job) other.job.asked = false
    if (arm.job && arm.job.line === lineId) { arm.job.asked = true; arm.waiting = null; return true }
    if (!arm.job || arm.phase === PHASE.PUSH) { arm.waiting = lineId; arm.delay = 0; return true }   // only the latest click waits
    if (arm.phase === PHASE.RETURN) { arm.waiting = lineId; finish(arm); return true }
    board.release(arm.job.line); board.reserve(lineId, arm.job.cord); arm.job.line = lineId; arm.job.asked = true; arm.waiting = null
    if (arm.phase === PHASE.CARRY) { arm.start = carried.get(arm.job.cord).slice(); arm.t = 0 }
    return true
  }

  /** Where everything is now, for the view to draw. */
  function pose() {
    const a = -body.lean, b = body.twist, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b)
    const cords = new Map()
    for (const c of board.cords.values()) {
      if (carried.has(c.id)) cords.set(c.id, {p: carried.get(c.id), q: [0, 0, 0, 1]})
      else if (c.line) cords.set(c.id, {p: add(board.lines.get(c.line).p, rotate(board.lines.get(c.line).q, [0, 0, SEATED])), q: board.lines.get(c.line).q})
    }
    return {
      arms: arms.map((arm, i) => {
        const [x, y, z] = R.shoulders[i], x1 = x * cb + z * sb, z1 = -x * sb + z * cb     // turn, then lean
        const root = [R.seat[0] + x1, R.hip + y * ca - z1 * sa, R.seat[2] + y * sa + z1 * ca]
        return {root, ...reach(root, arm.hand, R.upper, R.fore, R.extend, arm.side)}
      }),
      cords, lean: body.lean, twist: body.twist, head: {yaw: body.yaw, pitch: body.pitch},
    }
  }

  return {arms, send, step, pose, on: fn => { listeners.push(fn) }, /** The line that the head is turned to because the visitor asked for it, or null. */ get wanted() { return wanted() }}
}

function rotate(q, v) {
  const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0])
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]
}
