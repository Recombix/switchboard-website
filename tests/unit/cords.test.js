import {Vector3} from 'three'
import {describe, expect, it} from 'vitest'
import {REACH, swing} from '../../src/scene/cords.js'

const V = (x, y, z) => new Vector3(x, y, z)
/** Runs the swing for a time at 60 steps a second, and gives the path of the middle of the cord along x. */
function run(at, speed, rest, seconds) {
  const path = []
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) { swing(at, speed, rest, 1 / 60); path.push(at.x) }
  return path
}

describe('the weight of a cord', () => {
  it('leaves a cord that hangs in its place where it is', () => {
    const at = V(1, 2, 3), speed = V(0, 0, 0)
    swing(at, speed, V(1, 2, 3), 1 / 60)
    expect(at.toArray()).toEqual([1, 2, 3])
  })
  it('comes after a plug that moves, swings past its place, and settles there', () => {
    const at = V(0, 0, 0), speed = V(0, 0, 0), rest = V(.3, 0, 0), path = run(at, speed, rest, 3)
    expect(path[2], 'it comes after').toBeLessThan(.1)
    expect(Math.max(...path), 'it swings past').toBeGreaterThan(.32)
    expect(Math.max(...path), 'but not far past').toBeLessThan(.45)
    expect(at.distanceTo(rest), 'it settles').toBeLessThan(.002)
    expect(speed.length()).toBeLessThan(.01)
  })
  it('is never farther from its place than a cord is long', () => {
    const at = V(0, 0, 0), speed = V(0, 0, 0), rest = V(0, 0, 0)
    for (let i = 0; i < 120; i++) { rest.x += .2; swing(at, speed, rest, 1 / 60); expect(at.distanceTo(rest)).toBeLessThanOrEqual(REACH + 1e-9) }   // a plug that is thrown across the room
  })
  it('does not grow with a long frame', () => {
    const at = V(0, 0, 0), speed = V(0, 0, 0), rest = V(.3, 0, 0)
    for (let i = 0; i < 100; i++) swing(at, speed, rest, .25)
    expect(at.distanceTo(rest)).toBeLessThan(.002)
  })
  it('moves the same way in a long frame as in the short frames that make it up', () => {
    const a = V(0, 0, 0), sa = V(0, 0, 0), b = V(0, 0, 0), sb = V(0, 0, 0), rest = V(.3, .1, -.2)
    swing(a, sa, rest, 3 / 60)
    for (let i = 0; i < 3; i++) swing(b, sb, rest, 1 / 60)
    expect(a.distanceTo(b)).toBeLessThan(1e-9)
  })
})
