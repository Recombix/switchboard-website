import {Color} from 'three'
import {describe, expect, it} from 'vitest'
import {COOL, HEAT, createJewel, filament, flows, lightAt} from '../../src/scene/lamps.js'

const run = (level, on, seconds) => { for (let t = 0; t < seconds - 1e-9; t += 1 / 60) level = filament(level, on, 1 / 60); return level }

describe('a filament', () => {
  it('is most of the way to full a tenth of a second after the current starts', () => {
    expect(run(0, true, .1)).toBeGreaterThan(.9)
  })
  it('cools more slowly than it heats', () => {
    expect(COOL).toBeLessThan(HEAT)
    expect(run(1, false, .1)).toBeGreaterThan(.3)
    expect(run(1, false, .6)).toBeLessThan(.01)
  })
  it('stays between cold and full with a long frame', () => {
    expect(filament(0, true, 5)).toBeLessThanOrEqual(1)
    expect(filament(1, false, 5)).toBeGreaterThanOrEqual(0)
  })
  it('changes by the same amount in one step or in two', () => {
    expect(filament(filament(.2, true, .01), true, .01)).toBeCloseTo(filament(.2, true, .02), 10)
  })
})

describe('the current in a lamp', () => {
  it('flows in a lit lamp and a green lamp, and not in a lamp that is off', () => {
    expect([flows('lit', 0), flows('green', 3), flows('off', 1)]).toEqual([true, true, false])
  })
  it('comes and goes in a flashing lamp', () => {
    const on = Array.from({length: 120}, (_, i) => flows('flash', i / 60))
    expect(on).toContain(true); expect(on).toContain(false)
  })
})

describe('the colour of a lamp', () => {
  const amber = new Color(14, 8.4, 3.6)
  it('is the lamp\'s own colour when the filament is hot', () => {
    const full = lightAt(amber, 1, new Color()).toArray()
    ;[14, 8.4, 3.6].forEach((v, i) => expect(full[i]).toBeCloseTo(v, 4))
  })
  it('goes red as the filament cools, and dark when it is cold', () => {
    const half = lightAt(amber, .5, new Color())
    expect(half.g / half.r).toBeLessThan(8.4 / 14)
    expect(half.b / half.g).toBeLessThan(3.6 / 8.4)
    expect(lightAt(amber, 0, new Color()).toArray()).toEqual([0, 0, 0])
  })
})

// The lit glass is made by a change to a shader of the 3D library. This fails when an upgrade of the library moves the place.
it('puts the lamp\'s light into the glass shader', async () => {
  const {ShaderLib} = await import('three')
  const shader = {fragmentShader: ShaderLib.physical.fragmentShader}
  createJewel().onBeforeCompile(shader)
  expect(shader.fragmentShader).toContain('totalEmissiveRadiance = mix( mix( bulb, deep')
  expect(shader.fragmentShader.indexOf('totalEmissiveRadiance = mix(')).toBeLessThan(shader.fragmentShader.indexOf('vec3 outgoingLight ='))
})
