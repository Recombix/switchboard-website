// The stage: the renderer, the studio that the shiny parts reflect, the lights, the screen effects, and the frame loop.
import * as T from 'three'
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js'
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js'
import {SMAAPass} from 'three/examples/jsm/postprocessing/SMAAPass.js'
import {createJudge} from '../site/gate-rules.js'
import {createBloom} from './bloom.js'
import {addLens} from './lens.js'
import {SmoothScenePass, samplesOf} from './smooth.js'

const V = (x, y, z) => new T.Vector3(x, y, z)

// what the shiny parts reflect: a dark room, the yellow paper, and five soft lights
function studio() {
  const e = new T.Scene()
  const card = (w, h, c, i, p, at) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide}))
    m.position.copy(p); m.lookAt(at || V(0, 2, 0)); e.add(m)
  }
  e.add(new T.Mesh(new T.BoxGeometry(70, 50, 70), new T.MeshBasicMaterial({color: '#2b2010', side: T.BackSide})))
  card(70, 30, '#f6c21e', .8, V(0, 10, -14))                 // the paper: wall
  card(70, 70, '#f6c21e', .5, V(0, -2.5, 0), V(0, 10, 0))    // the paper: floor
  card(10, 7, '#fff7ea', 7.5, V(-10, 12, 11))                // the key light
  card(3.5, 12, '#ffffff', 4.5, V(13, 6, 7))                 // a strip on the right
  card(16, 3, '#ffffff', 3.6, V(0, 17, 3), V(0, 0, 3))       // a strip overhead
  card(7, 4, '#fff0cc', 3, V(9, 7, -10))                     // a rim light, back right
  card(5, 3, '#ffffff', 2.2, V(-3, 3, 16))                   // a low fill behind the camera
  return e
}

/**
 * @param {HTMLCanvasElement} canvas
 * @param {{onSlow?: () => void, grain?: boolean}} [options] onSlow is called when the device is too slow for the scene at its
 *   lowest quality. grain: the picture has a camera's grain, which changes with each frame
 */
export function createStage(canvas, {onSlow = () => {}, grain = true} = {}) {
  const renderer = new T.WebGLRenderer({canvas, antialias: false, powerPreference: 'high-performance'})
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap
  renderer.toneMapping = T.NeutralToneMapping; renderer.toneMappingExposure = 1
  renderer.info.autoReset = false                             // so that the counts are a whole frame's, not the last effect's
  const scene = new T.Scene(); scene.background = new T.Color('#d9a300')
  const camera = new T.PerspectiveCamera(30, 1, .5, 90)
  const pmrem = new T.PMREMGenerator(renderer), reflections = pmrem.fromScene(studio(), .015)
  scene.environment = reflections.texture; scene.environmentIntensity = .55; pmrem.dispose()

  const key = new T.DirectionalLight('#fff6e6', 3.1)
  key.position.set(-6.5, 10.5, 9.5); key.target.position.set(0, 1.8, 0)
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 9; key.shadow.blurSamples = 16
  key.shadow.bias = -.0003; key.shadow.normalBias = .03
  Object.assign(key.shadow.camera, {left: -10, right: 10, top: 9, bottom: -8, near: 1, far: 42})
  const rim = new T.DirectionalLight('#ffe3b8', 1.5); rim.position.set(7, 8, -2.5); rim.target.position.set(0, 2.4, 1.6)
  const wash = new T.SpotLight('#fff6d8', 1.1, 0, .5, 1, 0); wash.position.set(-1, 9, 8); wash.target.position.set(-1.5, 5.6, -4.2)
  scene.add(key, key.target, rim, rim.target, wash, wash.target, new T.HemisphereLight('#fffaf0', '#e0a800', .22))

  // The models carry baked shadows for the places where parts meet, so the picture needs no shading from its own depth.
  // That shading was measured: it took half of each frame at a sharp screen's density and changed nothing that the eye sees.
  // Edges: where the graphics card can, the scene is drawn with several samples of each pixel (see smooth.js). Where it
  // cannot, a filter smooths the finished picture. The filter cannot mend a part that is thinner than a pixel. The two
  // together were measured: the filter then takes a sixth of the frame rate, and the picture looks the same as with the
  // samples alone.
  let composer = null, output, lens, samples = 0, smooth = null, filter = null
  /** Builds the chain of effects: with `count` samples of each pixel in the scene or, when that is 0, with the filter. */
  function chain(count) {
    if (composer) { for (const pass of composer.passes) pass.dispose(); composer.dispose() }
    samples = count; smooth = count ? new SmoothScenePass(scene, camera, count) : null; filter = smooth ? null : new SMAAPass()
    composer = new EffectComposer(renderer, new T.WebGLRenderTarget(2, 2, {type: T.HalfFloatType, depthBuffer: !smooth}))   // the scene has its own depth when it has its own picture
    output = new OutputPass(); lens = addLens(output, {grain})
    composer.addPass(smooth ?? new RenderPass(scene, camera)); composer.addPass(createBloom()); composer.addPass(output)
    if (filter) composer.addPass(filter)
  }
  chain(samplesOf(renderer))

  let quality = 0, running = false, wanted = false, handle = 0, last = -1, clock = 0, frames = 0, triangles = 0, density = null
  const jobs = []
  // step 1 draws one pixel for each point, which changes nothing on a screen that is not sharp
  const judge = createJudge({steps: devicePixelRatio > 1 ? [0, 1, 2] : [0, 2]})

  function size() {
    const w = canvas.clientWidth || 2, h = canvas.clientHeight || 2
    renderer.setPixelRatio(Math.min(devicePixelRatio, quality === 0 ? 2 : 1))
    renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h)
    camera.aspect = w / h; camera.updateProjectionMatrix()
  }
  /** 0: the screen's own sharpness, up to 2. 1: one pixel for each point at most. 2: also no live shadows; the baked ones remain. */
  function setQuality(n) { quality = Math.max(0, Math.min(2, n)); key.castShadow = quality < 2; size() }

  function render(dt = 0) {
    renderer.info.reset(); lens.aim(camera); lens.tick(); composer.render(dt)
    // the card offered samples and then did not make the picture for them: the scene goes to the filter, and the frame is drawn again
    if (smooth?.failed) { chain(0); size(); lens.aim(camera); composer.render(dt) }
    triangles = renderer.info.render.triangles
  }

  /**
   * Makes the scene's programs before the first frame, off the main thread where the browser can. The scene is drawn into
   * a picture for the effects, and the library makes a different program for that picture than for the screen. So the
   * programs are made with that picture as the place to draw: made for the screen, they are never used, and the first
   * frame then makes every program again while the page waits.
   * @returns {Promise<void>} it settles when the programs are ready
   */
  function compile() {
    const before = renderer.getRenderTarget()
    renderer.setRenderTarget(smooth?.target ?? composer.readBuffer)
    // a browser that cannot make programs in parallel makes them here, and the library has a warning for the other call
    const ready = renderer.extensions.has('KHR_parallel_shader_compile') ? renderer.compileAsync(scene, camera) : Promise.resolve(renderer.compile(scene, camera))
    renderer.setRenderTarget(before)                            // the library has made every program by now; the wait is for the graphics card
    return ready.then(() => {})
  }

  function frame(now) {
    handle = requestAnimationFrame(frame)
    const raw = last < 0 ? 0 : Math.max(0, (now - last) / 1000), dt = Math.min(.04, raw); last = now; clock += dt; frames++   // a frame's time can be before the call that started the loop
    for (const job of jobs) job(dt, clock)
    render(dt)
    const verdict = judge.frame(raw)                            // a slow device loses one quality step at a time
    if (verdict === 'slow') onSlow(); else if (verdict) setQuality(verdict.quality)
  }
  // The loop runs when the page wants it and the tab is in view. A page that loads in a hidden tab starts when the tab is shown.
  function run() { if (running || !wanted || document.hidden) return; running = true; last = -1; judge.rest(); handle = requestAnimationFrame(frame) }
  function halt() { running = false; cancelAnimationFrame(handle) }
  function start() { wanted = true; run() }
  function stop() { wanted = false; halt() }
  const onHidden = () => { if (document.hidden) halt(); else run() }
  // the window can move to a screen of another sharpness with no change of its size
  const onDensity = () => { watchDensity(); size() }
  function watchDensity() {
    density?.removeEventListener('change', onDensity)
    density = matchMedia(`(resolution: ${devicePixelRatio}dppx)`); density.addEventListener('change', onDensity)
  }
  document.addEventListener('visibilitychange', onHidden); addEventListener('resize', size); watchDensity()
  function dispose() {
    stop(); document.removeEventListener('visibilitychange', onHidden); removeEventListener('resize', size); density.removeEventListener('change', onDensity)
    reflections.dispose(); for (const pass of composer.passes) pass.dispose(); composer.dispose(); renderer.dispose()
  }
  size()
  return {
    scene, camera, renderer, size, start, stop, render, compile, setQuality, dispose,
    /** Runs fn(dt, clock) before each frame is drawn. */
    each: fn => { jobs.push(fn) },
    /** Runs the frame jobs for a number of seconds without drawing, in steps of 1/60 second: for a still that is the same on every run. */
    advance(seconds) { for (let t = 0; t < seconds; t += 1 / 60) { clock += 1 / 60; for (const job of jobs) job(1 / 60, clock) } },
    get quality() { return quality }, get running() { return running }, /** The page wants the loop to run; it runs when the tab is in view. */ get wanted() { return wanted }, get frames() { return frames }, get triangles() { return triangles }, get clock() { return clock },
    /** The samples of each pixel that the scene is drawn with; 0 where the graphics card cannot, and the filter smooths the edges. */
    get samples() { return samples },
    /** The pass that draws the scene with those samples, or null. Its `target` is the multisampled picture. */
    get smooth() { return smooth },
    /** The filter on the finished picture, or null when the scene is drawn with several samples of each pixel. */
    get filter() { return filter },
    /** The settings of the lens, each as {value}: lensFalloff, and lensGrain, which is 0 in a still. */
    get lens() { return output.uniforms },
  }
}
