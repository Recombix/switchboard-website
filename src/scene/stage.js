// The stage: the renderer, the studio that the shiny parts reflect, the lights, the screen effects, and the frame loop.
import * as T from 'three'
import {EffectComposer} from 'three/examples/jsm/postprocessing/EffectComposer.js'
import {RenderPass} from 'three/examples/jsm/postprocessing/RenderPass.js'
import {UnrealBloomPass} from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import {OutputPass} from 'three/examples/jsm/postprocessing/OutputPass.js'
import {SMAAPass} from 'three/examples/jsm/postprocessing/SMAAPass.js'
import {N8AOPass} from 'n8ao'
import {isSlow} from '../site/gate-rules.js'

const V = (x, y, z) => new T.Vector3(x, y, z)
const WINDOW = 2, STEP_DOWN_FPS = 45, WARM_UP = 1.5          // seconds of frames that are judged; the rate that costs a quality step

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
 * @param {{onSlow?: () => void}} [options] onSlow is called when the device cannot hold 30 frames per second at the lowest quality
 */
export function createStage(canvas, {onSlow = () => {}} = {}) {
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
  key.castShadow = true; key.shadow.mapSize.set(4096, 4096); key.shadow.radius = 9; key.shadow.blurSamples = 16
  key.shadow.bias = -.0003; key.shadow.normalBias = .03
  Object.assign(key.shadow.camera, {left: -10, right: 10, top: 9, bottom: -8, near: 1, far: 42})
  const rim = new T.DirectionalLight('#ffe3b8', 1.5); rim.position.set(7, 8, -2.5); rim.target.position.set(0, 2.4, 1.6)
  const wash = new T.SpotLight('#fff6d8', 1.1, 0, .5, 1, 0); wash.position.set(-1, 9, 8); wash.target.position.set(-1.5, 5.6, -4.2)
  scene.add(key, key.target, rim, rim.target, wash, wash.target, new T.HemisphereLight('#fffaf0', '#e0a800', .22))

  const composer = new EffectComposer(renderer)
  const shade = new N8AOPass(scene, camera, 2, 2)             // soft contact shadows, from the picture's depth
  Object.assign(shade.configuration, {aoRadius: .7, distanceFalloff: 1, intensity: 2.4, gammaCorrection: false, halfRes: true, color: new T.Color('#2a1200')})
  shade.setQualityMode('Medium')
  const plain = new RenderPass(scene, camera); plain.enabled = false
  composer.addPass(shade); composer.addPass(plain)
  composer.addPass(new UnrealBloomPass(new T.Vector2(2, 2), .3, .6, 2.2)); composer.addPass(new OutputPass()); composer.addPass(new SMAAPass())

  let quality = 0, running = false, handle = 0, last = 0, clock = 0, frames = 0, triangles = 0
  const jobs = [], times = []

  function size() {
    const w = canvas.clientWidth || 2, h = canvas.clientHeight || 2
    renderer.setPixelRatio(quality === 0 ? Math.min(devicePixelRatio, 2) : 1)
    renderer.setSize(w, h, false); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h)
    camera.aspect = w / h; camera.updateProjectionMatrix()
  }
  /** 0: the screen's own sharpness, up to 2, and all effects. 1: one pixel for each point. 2: also no contact shadows from depth. */
  function setQuality(n) { quality = Math.max(0, Math.min(2, n)); shade.enabled = quality < 2; plain.enabled = quality === 2; times.length = 0; size() }

  function render(dt = 0) { renderer.info.reset(); composer.render(dt); triangles = renderer.info.render.triangles }

  // a slow device loses one quality step at a time; one that is still slow at the last step is reported
  function judge(dt) {
    if (clock < WARM_UP || dt > .5) return
    times.push(dt)
    let total = times.reduce((a, x) => a + x, 0)
    while (times.length > 1 && total - times[0] >= WINDOW) total -= times.shift()
    if (total < WINDOW) return
    if (quality < 2) { if (times.length / total < STEP_DOWN_FPS) setQuality(quality + 1) }
    else if (isSlow(times)) { times.length = 0; onSlow() }
  }
  function frame(now) {
    handle = requestAnimationFrame(frame)
    const raw = (now - last) / 1000, dt = Math.min(.04, raw); last = now; clock += dt; frames++
    for (const job of jobs) job(dt, clock)
    render(dt); judge(raw)
  }
  function start() { if (running || document.hidden) return; running = true; last = performance.now(); times.length = 0; handle = requestAnimationFrame(frame) }
  function stop() { running = false; cancelAnimationFrame(handle) }
  let paused = false
  const onHidden = () => { if (document.hidden) { paused = running; stop() } else if (paused) { paused = false; start() } }
  document.addEventListener('visibilitychange', onHidden); addEventListener('resize', size)
  function dispose() {
    stop(); document.removeEventListener('visibilitychange', onHidden); removeEventListener('resize', size)
    reflections.dispose(); composer.dispose(); renderer.dispose()
  }
  size()
  return {
    scene, camera, renderer, size, start, stop, render, setQuality, dispose,
    /** Runs fn(dt, clock) before each frame is drawn. */
    each: fn => { jobs.push(fn) },
    /** Runs the frame jobs for a number of seconds without drawing, in steps of 1/60 second: for a still that is the same on every run. */
    advance(seconds) { for (let t = 0; t < seconds; t += 1 / 60) { clock += 1 / 60; for (const job of jobs) job(1 / 60, clock) } },
    get quality() { return quality }, get running() { return running }, get frames() { return frames }, get triangles() { return triangles }, get clock() { return clock },
  }
}
