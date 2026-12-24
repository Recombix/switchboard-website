import {expect, it} from 'vitest'
import {createBloom} from '../../src/scene/bloom.js'

// The limit is put into a shader of the 3D library. This fails when an upgrade of the library changes that shader.
it('limits how bright a pixel counts for the glow', () => {
  expect(createBloom().materialHighPassFilter.fragmentShader).toContain('min( texel, vec4( 16.0 ) )')
})
