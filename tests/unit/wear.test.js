import {Color, ShaderLib} from 'three'
import {describe, expect, it} from 'vitest'
import {readFileSync} from 'node:fs'
import {MeshPhysicalMaterial} from 'three'
import {POOL_LIFT} from '../../src/scene/lamps.js'
import {CAVITY, alike, deepen, seeded, smoothNoise} from '../../src/scene/materials.js'
import {SCUFF_LIFT, tarnish} from '../../src/scene/wear.js'

describe('the brass of a socket ring', () => {
  it('is not the same on every ring, and is never brighter than new brass', () => {
    const random = seeded(23), rings = Array.from({length: 117}, () => tarnish(random, new Color()))
    expect(new Set(rings.map(c => c.getHexString())).size).toBeGreaterThan(100)
    for (const c of rings) {
      expect(c.r).toBeLessThanOrEqual(1); expect(c.r).toBeGreaterThanOrEqual(.86)
      expect(c.g, 'old brass goes brown, not green').toBeLessThanOrEqual(c.r)
      expect(c.b).toBeLessThanOrEqual(c.g)
    }
  })
  it('is the same on every visit', () => {
    expect(tarnish(seeded(23), new Color()).toArray()).toEqual(tarnish(seeded(23), new Color()).toArray())
  })
})

describe('the smooth noise of the paint', () => {
  const noise = smoothNoise(6, seeded(3))
  it('stays between 0 and 1', () => {
    for (let i = 0; i < 400; i++) { const v = noise(i * .137, i * .291); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1) }
  })
  it('repeats, so that the texture has no edge', () => {
    for (const [x, y] of [[.3, 1.7], [5.2, .4], [2.9, 5.99]]) { expect(noise(x + 6, y)).toBeCloseTo(noise(x, y), 6); expect(noise(x, y - 6)).toBeCloseTo(noise(x, y), 6) }
  })
  it('has no step: near points have near values', () => {
    for (let i = 0; i < 600; i++) { const x = i * .01; expect(Math.abs(noise(x + .001, 2.5) - noise(x, 2.5))).toBeLessThan(.004) }
  })
})

// The baked shadows are deepened by a change to a shader of the 3D library. This fails when an upgrade of the library moves the place.
it('takes a part of a baked shadow from the light of the studio lamps too', () => {
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader}
  deepen(shader)
  expect(shader.fragmentShader).toContain(`mix( 1., ambientOcclusion, ${CAVITY.toFixed(3)} )`)
  expect(shader.fragmentShader.indexOf('reflectedLight.directDiffuse *= cavity')).toBeLessThan(shader.fragmentShader.indexOf('vec3 totalDiffuse ='))
  // the clear coat and the cloth have their own sums in the library's shader, and the library must still name them so
  for (const name of ['clearcoatSpecularDirect', 'sheenSpecularDirect']) {
    expect(shader.fragmentShader).toContain(`${name} *= cavity`)
    expect(ShaderLib.physical.fragmentShader, `the library still uses ${name}`).toContain(name)
  }
})

it('keeps the shadow change in a copy of a material', () => {
  const first = new MeshPhysicalMaterial({color: '#d3200f'}); first.name = 'red'; first.onBeforeCompile = deepen
  const copy = alike(first)
  expect(copy).not.toBe(first)
  expect(copy.onBeforeCompile).toBe(deepen)
  expect(copy.name).toBe('red')
  expect(copy.color.getHexString()).toBe('d3200f')
})

// The scuffs and the light of the lamps have the colour of the paint, so a number card must hide them.
it('puts the scuffs and the light of the lamps under the number cards', () => {
  const layout = JSON.parse(readFileSync('public/models/layout.json', 'utf8')), bay = layout.bays.find(b => b.name === 'AGENTS')
  const card = bay.strips[0].p[2] - layout.sockets.find(s => s.bay === 'AGENTS').p[2]
  expect(card).toBeGreaterThan(0)
  expect(SCUFF_LIFT).toBeGreaterThan(0)
  expect(POOL_LIFT).toBeGreaterThan(SCUFF_LIFT)
  expect(POOL_LIFT).toBeLessThan(card)
  expect(card - POOL_LIFT, 'with room for the depth that a graphics card can tell apart').toBeGreaterThanOrEqual(.0003)
})
