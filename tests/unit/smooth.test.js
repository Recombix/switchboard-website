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

/** A renderer that keeps a list of what it was asked to draw, on a graphics card that makes the picture or does not. */
function fake({complete = true, lost = false} = {}) {
  const calls = [], asked = []; let target = null
  const gl = {FRAMEBUFFER: 1, FRAMEBUFFER_COMPLETE: 2, isContextLost: () => lost, checkFramebufferStatus: what => { asked.push(what); return complete ? 2 : 3 }}
  return {calls, asked, renderer: {getContext: () => gl, setRenderTarget(t) { target = t }, render(what, withCamera) { calls.push({into: target, what, withCamera}) }}}
}

it('draws the scene into its own multisampled picture, and then gives that picture to the next effect', () => {
  const scene = {}, camera = {}, pass = new SmoothScenePass(scene, camera, 4), read = {name: 'read'}, write = {name: 'write'}, {renderer, calls} = fake()
  pass.render(renderer, write, read)
  expect(pass.target.samples).toBe(4)
  expect(pass.target.resolveDepthBuffer).toBe(false)
  expect(pass.needsSwap).toBe(false)
  expect(pass.failed).toBe(false)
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

it('asks the graphics card once for each size whether it made the multisampled picture', () => {
  const pass = new SmoothScenePass({}, {}, 4), {renderer, asked} = fake()
  pass.render(renderer, {}, {}); pass.render(renderer, {}, {})
  expect(asked).toHaveLength(1)
  pass.setSize(800, 600)                                      // a picture of a new size is a new picture
  pass.render(renderer, {}, {}); pass.render(renderer, {}, {})
  expect(asked).toHaveLength(2)
})

it('says so, and draws nothing, when the graphics card did not make the multisampled picture', () => {
  const pass = new SmoothScenePass({}, {}, 4), {renderer, calls} = fake({complete: false})
  pass.render(renderer, {}, {})
  expect(pass.failed).toBe(true)
  expect(calls).toEqual([])
  pass.render(renderer, {}, {})
  expect(calls).toEqual([])
})

it('draws nothing and decides nothing while the browser has taken the 3D context away', () => {
  const pass = new SmoothScenePass({}, {}, 4), gone = fake({lost: true}), back = fake()
  pass.render(gone.renderer, {}, {})
  expect(gone.calls).toEqual([])
  expect(gone.asked).toEqual([])
  expect(pass.failed).toBe(false)
  pass.render(back.renderer, {}, {})                          // the question is asked when the context is there again
  expect(back.asked).toHaveLength(1)
  expect(back.calls).toHaveLength(2)
})
