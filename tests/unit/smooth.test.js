import {expect, it} from 'vitest'
import {SAMPLES, SmoothScenePass, samplesFrom} from '../../src/scene/smooth.js'

it('asks for four samples of each pixel, and takes the most that the graphics card offers up to that', () => {
  expect(SAMPLES).toBe(4)
  expect(samplesFrom([4, 2])).toBe(4)
  expect(samplesFrom(new Int32Array([16, 8, 4, 2]))).toBe(4)
  expect(samplesFrom([2, 4, 8])).toBe(4)                     // the order does not matter
  expect(samplesFrom([2])).toBe(2)
  expect(samplesFrom([8, 2], 4)).toBe(2)
})

it('does not multisample when the graphics card offers no count that fits', () => {
  expect(samplesFrom([])).toBe(0)
  expect(samplesFrom(null)).toBe(0)                           // the browser answers null when it does not know the kind of picture
  expect(samplesFrom(undefined)).toBe(0)
  expect(samplesFrom([16, 8])).toBe(0)
  expect(samplesFrom([1])).toBe(0)                            // one sample of each pixel is no multisampling
})

it('draws the scene into its own multisampled picture, and then gives that picture to the next effect', () => {
  const scene = {}, camera = {}, pass = new SmoothScenePass(scene, camera, 4), read = {name: 'read'}, write = {name: 'write'}
  const calls = []; let target = null
  const renderer = {
    setRenderTarget(t) { target = t },
    render(what, withCamera) { calls.push({into: target, what, withCamera}) },
  }
  pass.render(renderer, write, read)
  expect(pass.target.samples).toBe(4)
  expect(pass.target.resolveDepthBuffer).toBe(false)
  expect(pass.needsSwap).toBe(false)
  expect(calls).toHaveLength(2)
  expect(calls[0]).toEqual({into: pass.target, what: scene, withCamera: camera})
  expect(calls[1].into).toBe(read)                            // the effects read this buffer next, as after the library's RenderPass
  expect(calls[1].what.material.uniforms.tDiffuse.value).toBe(pass.target.texture)
})

it('follows the size of the picture', () => {
  const pass = new SmoothScenePass({}, {}, 4)
  pass.setSize(3456, 2234)
  expect([pass.target.width, pass.target.height]).toEqual([3456, 2234])
})
