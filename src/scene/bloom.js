// The glow of the lamps.
import {Vector2} from 'three'
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'

// A glint of a light on chrome is thousands of times brighter than a lamp, and would glow as a lamp does.
// So no pixel counts as brighter than this.
const GLOW_LIMIT = 16

export function createBloom() {
  const bloom = new UnrealBloomPass(new Vector2(2, 2), .3, .6, 2.2), filter = bloom.materialHighPassFilter
  filter.fragmentShader = filter.fragmentShader.replace('mix( outputColor, texel, alpha )', `mix( outputColor, min( texel, vec4( ${GLOW_LIMIT}.0 ) ), alpha )`)
  return bloom
}
