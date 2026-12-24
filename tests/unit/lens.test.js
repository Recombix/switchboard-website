import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js'
import {PerspectiveCamera} from 'three'
import {expect, it} from 'vitest'
import {FALLOFF, GRAIN, addLens} from '../../src/scene/lens.js'

// The lens is put into a shader of the 3D library. These fail when an upgrade of the library changes that shader.
it('darkens the corners before the light becomes screen colours, and adds the grain after', () => {
  const pass = new OutputPass(); addLens(pass)
  const shader = pass.material.fragmentShader, corner = shader.indexOf('lensCos2 * lensCos2'), tone = shader.indexOf('NeutralToneMapping( gl_FragColor.rgb )'), grain = shader.indexOf('lensNoise - .5')
  expect(corner).toBeGreaterThan(0)
  expect(tone).toBeGreaterThan(corner)
  expect(grain).toBeGreaterThan(shader.indexOf('sRGBTransferOETF'))
  expect(shader.indexOf('float lensHash( vec2 p )'), 'the grain\'s own function is outside main').toBeLessThan(shader.indexOf('void main()'))
  expect(shader.trim().endsWith('}')).toBe(true)
})

it('has grain in the live scene and none in a still', () => {
  const live = new OutputPass(), still = new OutputPass()
  addLens(live); addLens(still, {grain: false})
  expect(live.uniforms.lensGrain.value).toBe(GRAIN)
  expect(still.uniforms.lensGrain.value).toBe(0)
  expect(still.uniforms.lensFalloff.value).toBe(FALLOFF)
})

it('covers the camera\'s field of view, and gives each frame new grain', () => {
  const pass = new OutputPass(), lens = addLens(pass), camera = new PerspectiveCamera(30, 1.6, .5, 90)
  lens.aim(camera)
  const [x, y] = pass.uniforms.lensField.value
  expect(y).toBeCloseTo(Math.tan(15 * Math.PI / 180), 6)
  expect(x).toBeCloseTo(y * 1.6, 6)
  const seeds = new Set()
  for (let i = 0; i < 600; i++) { lens.tick(); const [x, y] = pass.uniforms.lensSeed.value; expect(x).toBeLessThan(64); expect(y).toBeLessThan(64); seeds.add(`${x},${y}`) }
  expect(seeds.size, 'ten seconds of frames, each with its own grain').toBe(600)
})
