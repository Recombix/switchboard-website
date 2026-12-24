// The marks of use on the board: scuffs in the paint round each socket, and brass that is not the same on every ring.
import * as T from 'three'
import {drawn} from './materials.js'

/** How wide the patch of scuffs round a socket is, and how many kinds of patch there are along one side of the texture. */
const PATCH = .38, KINDS = 2, CELL = 256
/** How far in front of the paint a patch lies: under the number cards, which are 0.0012 in front of it, and under the light of the lamps. */
export const SCUFF_LIFT = .0004

/** Draws the kinds of scuff patch: white where the paint is clean, grey where it is marked. The marks stay inside each patch. */
function scuffs(random) {
  return drawn(CELL * KINDS, CELL * KINDS, x => {
    x.fillStyle = '#fff'; x.fillRect(0, 0, CELL * KINDS, CELL * KINDS)
    for (let k = 0; k < KINDS * KINDS; k++) {
      const cx = (k % KINDS + .5) * CELL, cy = (Math.floor(k / KINDS) + .5) * CELL, R = CELL / 2
      // the grime that fingers leave just outside the brass
      const halo = x.createRadialGradient(cx, cy, R * .5, cx, cy, R * .86)
      halo.addColorStop(0, 'rgba(96,70,30,.2)'); halo.addColorStop(.35, 'rgba(96,70,30,.1)'); halo.addColorStop(1, 'rgba(96,70,30,0)')
      x.fillStyle = halo; x.beginPath(); x.arc(cx, cy, R * .86, 0, 7); x.fill()
      // the scratches of plugs that missed the hole: short, and mostly along the way a hand moves
      x.lineCap = 'round'
      for (let n = 0; n < 34; n++) {
        const a = random() * Math.PI * 2, r = R * (.52 + random() * random() * .3), turn = a + Math.PI / 2 + (random() - .5) * 1.9, length = R * (.02 + random() * random() * .14)
        const sx = cx + Math.cos(a) * r, sy = cy + Math.sin(a) * r, ex = sx + Math.cos(turn) * length, ey = sy + Math.sin(turn) * length
        if (Math.hypot(ex - cx, ey - cy) > R * .88) continue
        x.strokeStyle = `rgba(70,48,18,${(.07 + random() * .17).toFixed(3)})`; x.lineWidth = .7 + random() * 1.1
        x.beginPath(); x.moveTo(sx, sy); x.quadraticCurveTo((sx + ex) / 2 + (random() - .5) * 2, (sy + ey) / 2 + (random() - .5) * 2, ex, ey); x.stroke()
      }
      // chips
      for (let n = 0; n < 9; n++) {
        const a = random() * Math.PI * 2, r = R * (.52 + random() * .22)
        x.fillStyle = `rgba(60,40,14,${(.1 + random() * .2).toFixed(3)})`; x.beginPath(); x.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, .6 + random() * 1.3, 0, 7); x.fill()
      }
    }
  }, {srgb: true})
}

/** The material of the scuff patches: it takes light away from the paint under it, and nothing where the patch is white. */
export function createScuffMaterial(random) {
  return new T.ShaderMaterial({
    name: 'scuffs', blending: T.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false,
    uniforms: {marks: {value: scuffs(random)}},
    vertexShader: /* glsl */`
      attribute vec3 kind;
      varying vec2 vAt; varying float vStrength;
      void main() {
        vAt = ( uv + kind.xy ) / ${KINDS}.; vStrength = kind.z;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1. );
      }`,
    fragmentShader: /* glsl */`
      uniform sampler2D marks;
      varying vec2 vAt; varying float vStrength;
      void main() { gl_FragColor = vec4( mix( vec3( 1. ), texture2D( marks, vAt ).rgb, vStrength ), 1. ); }`,
  })
}

/**
 * Puts a patch of scuffs on the panel round each socket. No two sockets have the same: each has its own kind, turn and strength.
 * @param {{p: number[], q: number[]}[]} sockets
 * @param {() => number} random
 * @returns {import('three').InstancedMesh}
 */
export function createScuffs(sockets, random) {
  const geometry = new T.PlaneGeometry(PATCH, PATCH), kind = new Float32Array(sockets.length * 3)
  const mesh = new T.InstancedMesh(geometry, createScuffMaterial(random), sockets.length)
  const p = new T.Vector3(), q = new T.Quaternion(), turn = new T.Quaternion(), out = new T.Vector3(), Z = new T.Vector3(0, 0, 1), one = new T.Vector3(1, 1, 1), m = new T.Matrix4()
  sockets.forEach((s, i) => {
    q.fromArray(s.q); p.fromArray(s.p).add(out.set(0, 0, SCUFF_LIFT).applyQuaternion(q))
    m.compose(p, q.multiply(turn.setFromAxisAngle(Z, random() * Math.PI * 2)), one); mesh.setMatrixAt(i, m)
    kind.set([Math.floor(random() * KINDS), Math.floor(random() * KINDS), .35 + random() * .65], i * 3)
  })
  geometry.setAttribute('kind', new T.InstancedBufferAttribute(kind, 3))
  mesh.castShadow = mesh.receiveShadow = false
  return mesh
}

/** The colour that one brass ring has of the light it reflects: some rings are a little darker and browner than others. */
export function tarnish(random, target = new T.Color()) {
  const age = random() ** 2, bright = .86 + random() * .14
  return target.setRGB(bright, bright * (1 - .1 * age), bright * (1 - .26 * age))
}
