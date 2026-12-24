// The lamps of the board: how hot each filament is, the lit glass, and the light that a lamp throws on the panel.
import * as T from 'three'

/** How fast a filament heats and cools, as rates per second. A lamp comes on in a blink and dies away more slowly. */
export const HEAT = 30, COOL = 10
/** A flashing lamp is on for half of each turn of this many radians per second. */
const FLASH = 9
/** How much of a lamp's light the paint of the panel gives back, and how far above the panel the light comes from. */
const POOL = .3, HEIGHT = .06, POOL_SIZE = .8
/**
 * How far in front of the paint the patch of light lies. The number cards are 0.0012 in front of the paint, so they hide
 * the patch: it has the colour of the paint, and it would turn the ink of a number orange.
 */
export const POOL_LIFT = .0008
const AMBER = new T.Color(10, 6.2, 1.2)
const COLOUR = {lit: AMBER, flash: AMBER, green: new T.Color(.6, 6, 2)}
const PAINT = new T.Color('#f6ba0a')

/**
 * One step of a filament.
 * @param {number} level how hot it is, from 0 (cold) to 1
 * @param {boolean} on the current flows
 * @param {number} dt seconds
 * @returns {number} the new level
 */
export function filament(level, on, dt) {
  return level + ((on ? 1 : 0) - level) * (1 - Math.exp(-dt * (on ? HEAT : COOL)))
}

/** The current flows in a lamp of this state at this time. */
export function flows(state, clock) {
  return state === 'flash' ? Math.sin(clock * FLASH) > 0 : state !== 'off'
}

/**
 * The colour of a lamp's light at a level: a filament that cools goes from white-hot to red before it is dark.
 * @param {import('three').Color} target is set and returned
 */
export function lightAt(colour, level, target) {
  return target.setRGB(colour.r * level, colour.g * level ** 1.5, colour.b * level ** 2.2)
}

/** The glass of a lit lamp: the bulb shows white-hot in the middle, and the glass shows its own colour toward the rim. */
export function createJewel() {
  const jewel = new T.MeshPhysicalMaterial({color: '#000000', roughness: .12, clearcoat: 1, clearcoatRoughness: .04})
  jewel.name = 'jewel'
  jewel.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
      #ifdef USE_COLOR
        float facing = saturate( dot( normal, normalize( vViewPosition ) ) );
        vec3 bulb = vColor.rgb, deep = bulb * bulb / max( max( bulb.r, max( bulb.g, bulb.b ) ), 1e-4 );
        totalEmissiveRadiance = mix( mix( bulb, deep, .5 ) * .2, bulb, pow( facing, 8. ) );
      #endif`)
  }
  return jewel
}

/** The light of a lamp on the panel round it: what a small light just above a flat, painted surface gives. */
export function createPool() {
  return new T.ShaderMaterial({
    name: 'pool', blending: T.AdditiveBlending, depthWrite: false, transparent: true,
    uniforms: {paint: {value: PAINT.clone().multiplyScalar(POOL)}, height2: {value: (HEIGHT / POOL_SIZE) ** 2}},
    vertexShader: /* glsl */`
      varying vec2 vAt; varying vec3 vLight;
      void main() {
        vAt = uv - .5; vLight = instanceColor;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1. );
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 paint; uniform float height2;
      varying vec2 vAt; varying vec3 vLight;
      void main() {
        float r2 = dot( vAt, vAt );
        float light = pow( height2 / ( r2 + height2 ), 1.5 ) * ( 1. - smoothstep( .1, .25, r2 ) );   // nothing at the edge of the patch
        gl_FragColor = vec4( vLight * paint * light, 1. );
      }`,
  })
}

/**
 * @param {object} o
 * @param {import('three').Scene} o.scene
 * @param {import('three').BufferGeometry} o.dome the glass of one lamp
 * @param {{id: string, p: number[], q: number[]}[]} o.places where each line's lamp is, and which way it faces
 * @param o.board the board's state
 * @returns {{update(dt: number, clock: number): void, level(id: string): number}}
 */
export function createLamps({scene, dome, places, board}) {
  const NONE = new T.Matrix4().makeScale(0, 0, 0), p = new T.Vector3(), q = new T.Quaternion(), out = new T.Vector3(), light = new T.Color()
  const glass = new T.InstancedMesh(dome, createJewel(), places.length)
  const pool = new T.InstancedMesh(new T.PlaneGeometry(1, 1), createPool(), places.length)
  for (const mesh of [glass, pool]) { mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; scene.add(mesh) }   // the lamps come and go, so the bounds are not known
  pool.renderOrder = 1; pool.name = 'the light of the lamps on the panel'; glass.name = 'the glass of the lit lamps'

  const lamps = new Map(places.map((place, i) => {
    q.fromArray(place.q); p.fromArray(place.p)
    const on = new T.Matrix4().compose(p, q, new T.Vector3(1.08, 1.08, 1.08))
    const patch = new T.Matrix4().compose(p.clone().add(out.set(0, 0, POOL_LIFT).applyQuaternion(q)), q, new T.Vector3(POOL_SIZE, POOL_SIZE, 1))
    const state = board.lines.get(place.id).lamp
    return [place.id, {i, on, patch, level: state === 'off' ? 0 : 1, colour: COLOUR[state] ?? COLOUR.lit}]   // a lamp that is on at the start is hot already
  }))
  const moving = new Set(places.filter(place => board.lines.get(place.id).lamp === 'flash').map(place => place.id))   // a lamp that flashes never rests
  function draw(lamp) {
    const lit = lamp.level > 0
    lightAt(lamp.colour, lamp.level, light)
    glass.setMatrixAt(lamp.i, lit ? lamp.on : NONE); glass.setColorAt(lamp.i, light)
    pool.setMatrixAt(lamp.i, lit ? lamp.patch : NONE); pool.setColorAt(lamp.i, light)
  }
  function sent() { for (const mesh of [glass, pool]) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true }
  for (const lamp of lamps.values()) draw(lamp)
  sent()
  board.on(event => { if (lamps.has(event.line)) moving.add(event.line) })

  /** Call once a frame. */
  function update(dt, clock) {
    if (!moving.size) return
    for (const id of moving) {
      const lamp = lamps.get(id), state = board.lines.get(id).lamp, on = flows(state, clock)
      if (state !== 'off') lamp.colour = COLOUR[state]
      lamp.level = filament(lamp.level, on, dt)
      if (on && lamp.level > .995) lamp.level = 1
      if (!on && lamp.level < .004) lamp.level = 0
      if (state !== 'flash' && lamp.level === (on ? 1 : 0)) moving.delete(id)        // it has arrived
      draw(lamp)
    }
    sent()
  }
  return {update, level: id => lamps.get(id).level}
}
