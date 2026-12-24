// The weight of a cord: its middle is a mass on a spring that follows where the cord would hang if it had none.

/** How fast the middle of a cord swings, in radians per second, how soon the swing dies (1 = at once), and how far it can be from its place. */
export const SWING = 10.5, DAMPING = .3, REACH = .45

/**
 * One step of the swing. It changes at and speed in place.
 * @param {import('three').Vector3} at where the middle of the cord is
 * @param {import('three').Vector3} speed how fast it moves
 * @param {import('three').Vector3} rest where it would hang with no weight
 * @param {number} dt seconds; a long step is taken in parts, so that the swing never grows
 * @returns {[import('three').Vector3, import('three').Vector3]} at and speed
 */
export function swing(at, speed, rest, dt) {
  for (let left = dt; left > 1e-6; left -= 1 / 60) {
    const h = Math.min(left, 1 / 60)
    speed.x += ((rest.x - at.x) * SWING * SWING - speed.x * 2 * DAMPING * SWING) * h
    speed.y += ((rest.y - at.y) * SWING * SWING - speed.y * 2 * DAMPING * SWING) * h
    speed.z += ((rest.z - at.z) * SWING * SWING - speed.z * 2 * DAMPING * SWING) * h
    at.x += speed.x * h; at.y += speed.y * h; at.z += speed.z * h
  }
  // a cord is only so long
  const dx = at.x - rest.x, dy = at.y - rest.y, dz = at.z - rest.z, far = Math.hypot(dx, dy, dz)
  if (far > REACH) { const k = REACH / far; at.set(rest.x + dx * k, rest.y + dy * k, rest.z + dz * k) }
  return [at, speed]
}
