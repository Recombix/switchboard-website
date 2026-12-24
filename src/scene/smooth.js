// Smooth edges. The scene is drawn with four samples of each pixel (two, where the graphics card offers no more), so that
// a part thinner than a pixel keeps its share of every pixel that it crosses. A filter on the finished picture cannot do this: such a part is drawn in some pixels and
// lost in the others, and the filter sees a row of dashes.
import {HalfFloatType, ShaderMaterial, WebGLRenderTarget} from 'three'
import {FullScreenQuad, Pass} from 'three/examples/jsm/postprocessing/Pass.js'
import {CopyShader} from 'three/examples/jsm/shaders/CopyShader.js'

/** The samples of each pixel that the scene asks for. */
export const SAMPLES = 4

/**
 * @param {ArrayLike<number> | null | undefined} offered the sample counts that the graphics card offers for the scene's kind of picture
 * @param {number} [most] the count that the scene asks for
 * @returns {number} the largest offered count from 2 to `most`; 0 when there is none, and then the scene is not multisampled
 */
export function samplesFrom(offered, most = SAMPLES) {
  let best = 0
  for (const count of Array.from(offered ?? [])) if (count >= 2 && count <= most && count > best) best = count
  return best
}

/**
 * How many samples of each pixel this graphics card can draw the scene with. The scene is a picture of 16-bit floats,
 * and a card that draws such a picture does not always multisample it.
 * @param {import('three').WebGLRenderer} renderer
 */
export function samplesOf(renderer) {
  const gl = renderer.getContext()
  if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return 0
  return samplesFrom(gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES))
}

/**
 * Draws the scene with several samples of each pixel, and gives the picture to the effects that come after it.
 * It has its own multisampled picture, so that those effects are not multisampled too: they have no edges, and each
 * multisampled picture of a sharp screen is some hundreds of megabytes.
 */
export class SmoothScenePass extends Pass {
  /**
   * @param {import('three').Scene} scene
   * @param {import('three').Camera} camera
   * @param {number} samples
   */
  constructor(scene, camera, samples) {
    super()
    this.scene = scene; this.camera = camera
    /** The card made the multisampled picture at its present size: not yet asked, and the answer. */
    this.checked = false; this.failed = false
    this.needsSwap = false                                    // as the library's RenderPass: the picture goes where the next effect reads
    this.target = new WebGLRenderTarget(2, 2, {type: HalfFloatType, samples, resolveDepthBuffer: false})   // no effect reads the depth
    this.copy = new FullScreenQuad(new ShaderMaterial({
      name: 'the scene, to the effects', uniforms: {tDiffuse: {value: this.target.texture}, opacity: {value: 1}},
      vertexShader: CopyShader.vertexShader, fragmentShader: CopyShader.fragmentShader, depthTest: false, depthWrite: false,
    }))
  }
  setSize(width, height) { this.target.setSize(width, height); this.checked = false }
  render(renderer, writeBuffer, readBuffer) {
    renderer.setRenderTarget(this.target)
    if (!this.checked) {
      // A graphics card can offer a sample count and then not make the picture: its list was wrong, or it has no memory
      // left for a picture of this size. Nothing else reports that, and the scene would stay empty. The stage reads
      // `failed` after each frame. A context that the browser has taken away gives no answer, so it is asked again.
      const gl = renderer.getContext()
      if (gl.isContextLost()) return
      this.checked = true; this.failed = gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE
    }
    if (this.failed) return
    renderer.render(this.scene, this.camera)
    renderer.setRenderTarget(readBuffer); this.copy.render(renderer)
  }
  dispose() { this.target.dispose(); this.copy.material.dispose(); this.copy.dispose() }
}
