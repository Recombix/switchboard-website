// Draws the room, the board and the robot from the model parts and the state of the board and the robot.
import * as T from 'three'
import {swing} from './cords.js'
import {createLamps} from './lamps.js'
import {alike, drawn, seeded, withShadow} from './materials.js'
import {cardAt, headline as headlinePlace} from './stations.js'
import {createScuffs, tarnish} from './wear.js'

const V = (x, y, z) => new T.Vector3(x, y, z)
const FONT = 'Overpass, "Avenir Next", "Helvetica Neue", sans-serif'
const INK = '#1a1306', LETTERS = '#efe6d2'
const KEY_RED = new T.Color('#d3200f'), KEY_BLACK = new T.Color('#0b0a09')
const CARD_SECONDS = 3
const meshesOf = object => { const out = []; object.traverse(o => { if (o.isMesh) out.push(o) }); return out }
const spot = (p, q, scale = 1) => new T.Matrix4().compose(V(...p), new T.Quaternion(...q), V(scale, scale, scale))

/** White lettering on black, for a material's alphaMap: only the letters are drawn on the surface. */
function lettering(w, h, draw) {
  return drawn(w, h, x => { x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; draw(x) })
}
/** A printed card: dark letters on cream. */
function printed(w, h, font, items) {
  return drawn(w, h, x => {
    x.fillStyle = '#f4ecd8'; x.fillRect(0, 0, w, h); x.fillStyle = '#1b1508'; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'
    for (const [text, px, py] of items) x.fillText(text, px, py)
  }, {srgb: true})
}

/** A tube along a curve, with its points moved in place each time the curve changes. */
function createTube(material, {segments = 36, sides = 10, radius = .04} = {}) {
  const rows = segments + 1, ring = sides + 1, pos = new Float32Array(rows * ring * 3), nor = new Float32Array(rows * ring * 3), uv = new Float32Array(rows * ring * 2), index = []
  for (let i = 0; i < rows; i++) for (let j = 0; j < ring; j++) { uv[(i * ring + j) * 2] = i / segments; uv[(i * ring + j) * 2 + 1] = j / sides }
  for (let i = 0; i < segments; i++) for (let j = 0; j < sides; j++) { const a = i * ring + j, b = a + ring; index.push(a, a + 1, b, b, a + 1, b + 1) }      // the outside is the front
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(pos, 3)); geometry.setAttribute('normal', new T.BufferAttribute(nor, 3)); geometry.setAttribute('uv', new T.BufferAttribute(uv, 2)); geometry.setIndex(index)
  const mesh = new T.Mesh(geometry, material); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true
  const P = V(), D = V(), N = V(), B = V(), last = V(), axis = V(), n = V()
  /** Moves the tube onto the cubic curve through a, with control points b and c, to d. */
  mesh.follow = (a, b, c, d) => {
    for (let i = 0; i < rows; i++) {
      const t = i / segments, u = 1 - t
      P.set(0, 0, 0).addScaledVector(a, u * u * u).addScaledVector(b, 3 * u * u * t).addScaledVector(c, 3 * u * t * t).addScaledVector(d, t * t * t)
      D.set(0, 0, 0).addScaledVector(a, -3 * u * u).addScaledVector(b, 3 * u * u - 6 * u * t).addScaledVector(c, 6 * u * t - 3 * t * t).addScaledVector(d, 3 * t * t).normalize()
      if (i === 0) { N.set(0, 1, 0).addScaledVector(D, -D.y); if (N.lengthSq() < 1e-6) N.set(1, 0, 0); N.normalize() }
      else { axis.crossVectors(last, D); const s = axis.length(); if (s > 1e-7) N.applyAxisAngle(axis.divideScalar(s), Math.asin(Math.min(1, s))) }   // carry the side direction along
      last.copy(D); B.crossVectors(D, N)
      for (let j = 0; j < ring; j++) {
        const w = j / sides * Math.PI * 2, k = (i * ring + j) * 3
        n.set(0, 0, 0).addScaledVector(N, Math.cos(w)).addScaledVector(B, Math.sin(w))
        nor[k] = n.x; nor[k + 1] = n.y; nor[k + 2] = n.z; pos[k] = P.x + n.x * radius; pos[k + 1] = P.y + n.y * radius; pos[k + 2] = P.z + n.z * radius
      }
    }
    geometry.attributes.position.needsUpdate = geometry.attributes.normal.needsUpdate = true
  }
  return mesh
}

/**
 * @param {object} o
 * @param o.stage the stage (createStage)
 * @param {Map<string, import('three').Object3D>} o.parts the model parts by name (loadModels)
 * @param o.layout layout.json
 * @param o.board the board's state
 * @param o.robot the robot's state
 * @param o.materials the material library
 * @param {HTMLElement[]} o.cards the two cards that say what a plug means, left and right
 */
export function createView({stage, parts, layout, board, robot, materials, cards = []}) {
  const {scene, camera} = stage, R = layout.robot, RIG = layout.rig
  const part = name => { const p = parts.get(name); if (!p) throw new Error(`view: the part ${name} is missing`); return p }
  const shadowOf = name => meshesOf(part(name))[0].material.aoMap
  // the textures with lettering of a fixed size: they are drawn again in place when the font arrives late
  const letters = []; let lettered = 1
  const letter = texture => { letters.push(texture); return texture }

  // ---------- the room and the cabinets ----------
  const sweep = part('Sweep'); sweep.traverse(o => { o.castShadow = false }); scene.add(sweep)
  for (const bay of layout.bays) {
    const g = new T.Group(); g.position.set(...bay.p); g.rotation.y = bay.ry; g.add(part(bay.part).clone()); scene.add(g)
    const px = 2048 / bay.strips[0].w
    for (const [r, strip] of bay.strips.entries()) {
      const h = Math.round(2048 * strip.h / strip.w)
      const numbers = Array.from({length: bay.cols}, (_, c) => [String(r * bay.cols + c + 1).padStart(2, '0'), 1024 + (c - (bay.cols - 1) / 2) * bay.pitch * px, h / 2 + 2])
      const card = new T.Mesh(new T.PlaneGeometry(strip.w, strip.h), new T.MeshPhysicalMaterial({map: letter(printed(2048, h, `800 ${Math.round(h * .84)}px ${FONT}`, numbers)), roughness: .8}))
      card.position.set(...strip.p); card.receiveShadow = true; g.add(card)
    }
    const title = new T.Mesh(new T.PlaneGeometry(bay.title.w, bay.title.h), new T.MeshPhysicalMaterial({map: letter(printed(768, Math.round(768 * bay.title.h / bay.title.w), `800 46px ${FONT}`, [[bay.name, 384, 44]])), roughness: .8}))
    title.position.set(...bay.title.p); title.receiveShadow = true; g.add(title)
  }
  for (const p of layout.pillars) { const o = part('Pillar').clone(); o.position.set(...p); scene.add(o) }

  // ---------- the parts that are placed many times ----------
  function many(name, matrices, {cast = true, material} = {}) {
    return meshesOf(part(name)).map(mesh => {
      const im = new T.InstancedMesh(mesh.geometry, material ?? mesh.material, matrices.length)
      matrices.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = cast; im.receiveShadow = true; scene.add(im)
      return im
    })
  }
  const sockets = layout.sockets, lampAt = s => [s.p[0], s.p[1] + layout.lamp.dy, s.p[2]]
  // the small parts of a socket cast no live shadow: their baked shadows show the same, and they are half of the board's triangles
  // no two sockets are the same: the brass of each ring has its own age, and the paint round it its own scuffs
  const worn = seeded(23), brass = new T.Color()
  for (const ring of many('SocketRing', sockets.map(s => spot(s.p, s.q)), {cast: false})) sockets.forEach((_, i) => ring.setColorAt(i, tarnish(worn, brass)))
  scene.add(createScuffs(sockets, worn))
  many('SocketSleeve', sockets.map(s => spot(s.p, s.q)), {cast: false})
  many('LampBezel', sockets.map(s => spot(lampAt(s), s.q)), {cast: false})
  many('LampDome', sockets.map(s => spot(lampAt(s), s.q)), {cast: false})
  many('Grommet', layout.cords.map(c => spot([c.base[0], layout.deskY, c.base[2]], [0, 0, 0, 1])), {cast: false})
  const half = new T.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI)
  const keyAt = layout.keys.map(k => { const q = new T.Quaternion(...k.q); if (k.away) q.multiply(half); return new T.Matrix4().compose(V(...k.p), q, V(1, 1, 1)) })
  for (const im of many('DeskKey', keyAt)) {
    if (im.material.name !== 'red') continue
    im.material = alike(im.material); im.material.color.set('#ffffff')                  // the ball takes its colour from the key
    layout.keys.forEach((k, i) => im.setColorAt(i, k.red ? KEY_RED : KEY_BLACK))
  }
  // a lamp that is on: lit glass over the dark glass, and its light on the panel
  const lamps = createLamps({scene, dome: meshesOf(part('LampDome'))[0].geometry, places: sockets.map(s => ({id: s.id, p: lampAt(s), q: s.q})), board})

  // ---------- the cords ----------
  const cords = layout.cords.map((c, i) => {
    const plug = part('Plug').clone()
    for (const m of meshesOf(plug)) if (m.material.name === 'white') m.material = withShadow(materials.shell(c.colour), m.material.aoMap)
    const tube = createTube(materials.cloth(c.colour))
    scene.add(plug, tube)
    return {...c, plug, tube, base: V(...c.base), sway: i * 1.7, still: c.bay !== 'AGENTS', belly: null, speed: V()}
  })
  const tail = V(), out = V(), c1 = V(), c2 = V(), lag = V()
  function drawCord(c, at, clock, dt) {
    c.plug.visible = c.tube.visible = Boolean(at)
    if (!at) { c.belly = null; return }
    if (at.held) c.still = false                             // from the first time that the robot holds it, a cord has weight
    c.plug.position.fromArray(at.p); c.plug.quaternion.fromArray(at.q)
    tail.set(0, 0, layout.plug.tail).applyQuaternion(c.plug.quaternion).add(c.plug.position); out.set(0, 0, .62).applyQuaternion(c.plug.quaternion)
    const s = Math.sin(clock * 1.3 + c.sway) * .03
    c1.copy(tail).add(out); c1.x += s; c1.y -= .1
    c2.copy(c.base); c2.x += (tail.x - c.base.x) * .15 + s; c2.y += .95; c2.z += .35
    if (!c.still) {
      // the cord has weight: its middle comes after the plug, swings past, and settles
      if (!c.belly) { c.belly = c1.clone(); c.speed.set(0, 0, 0) }
      const [x, v] = swing(c.belly, c.speed, c1, dt)
      lag.subVectors(x, c1); c1.copy(x); c2.addScaledVector(lag, .55)
    }
    c.tube.follow(tail, c1, c2, c.base)
  }

  // ---------- the robot ----------
  // The robot is drawn in its own frame, which turns round the point that the bays face when the stool glides.
  // With the stool in front of the AGENTS bay the frame is the room.
  const orbit = new T.Group(), inner = new T.Group(), pivot = robot.rail.pivot
  orbit.position.set(...pivot); inner.position.set(...pivot).negate(); orbit.add(inner); scene.add(orbit)
  const seat = new T.Group(); seat.position.set(...R.seat); seat.add(part('Stool'), part('Legs'), part('Pelvis'))
  const body = new T.Group(); body.position.set(0, R.hip, 0); body.add(part('Torso'), part('Neck'))
  const head = new T.Group(); head.position.set(...RIG.head); head.add(part('Head'))
  body.add(head); seat.add(body); inner.add(seat)
  {
    const label = part('Label'), [mesh] = meshesOf(label)
    const mask = letter(lettering(512, 200, x => { x.font = `900 104px ${FONT}`; x.fillText('SB-01', 14, 108); x.font = `800 40px ${FONT}`; x.fillText('OPERATOR', 18, 174) }))
    mask.flipY = false
    // The letters are blended onto the torso, as the headline is onto the wall. Letters cut out at a hard edge have steps,
    // and the samples of each pixel do not smooth a cut inside a surface.
    mesh.material = new T.MeshPhysicalMaterial({color: LETTERS, alphaMap: mask, transparent: true, depthWrite: false, roughness: .45, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2})
    mesh.castShadow = false; body.add(label)
  }
  const arms = [-1, 1].map((side, i) => {
    const take = name => { const o = i ? part(name) : part(name).clone(); inner.add(o); return o }
    const finger = [part('Finger').clone(), i ? part('Finger') : part('Finger').clone()]; inner.add(...finger)
    return {side, cap: take('ShoulderCap'), upper: take('UpperArm'), elbow: take('Elbow'), fore: take('Forearm'), rod: take('Rod'), hand: take('Hand'), finger,
      reach: V(-side * .3, .95, 0).normalize(), tilt: new T.Quaternion().setFromAxisAngle(V(0, 0, 1), -side * RIG.capTilt), open: RIG.fingerOpen, aim: null}
  })
  const root = V(), elbow = V(), grip = V(), wrist = V(), d = V(), pole = V(), Y = V(), Z = V(), X = V(), want = V(), at = V(), FRONT = V(0, 0, 1), basis = new T.Matrix4()
  const put = (object, x, y, z, p) => { basis.makeBasis(x, y, z); object.quaternion.setFromRotationMatrix(basis); object.position.copy(p) }
  const across = (y, target) => { Z.copy(pole).addScaledVector(y, -pole.dot(y)).normalize(); X.crossVectors(y, Z); return target }   // +z is the outside of the elbow
  function drawArm(arm, pose, state, dt) {
    root.fromArray(pose.root); elbow.fromArray(pose.elbow); grip.fromArray(pose.wrist)
    d.subVectors(grip, root).normalize(); pole.set(arm.side * .8, -.85, .25).addScaledVector(d, -pole.dot(d)).normalize()
    // the hand comes to the plug from the side that the forearm is on, and never along the plug
    want.subVectors(grip, elbow); want.z = 0; want.addScaledVector(arm.reach, .35).normalize()
    if (!arm.aim) arm.aim = want.clone(); else arm.aim.lerp(want, 1 - Math.exp(-dt * 12)).normalize()
    wrist.copy(grip).addScaledVector(arm.aim, -RIG.wrist)
    put(arm.cap, V(1, 0, 0), V(0, 1, 0), FRONT, root); arm.cap.quaternion.copy(body.quaternion).multiply(arm.tilt)
    Y.subVectors(elbow, root).normalize(); across(Y); put(arm.upper, X, Y, Z, root); put(arm.elbow, X, Y, Z, elbow)
    Y.subVectors(wrist, elbow); const length = Y.length(); Y.divideScalar(length); across(Y); put(arm.fore, X, Y, Z, elbow)
    at.copy(elbow).addScaledVector(Y, RIG.rodBase); put(arm.rod, X, Y, Z, at); arm.rod.scale.y = Math.max(.02, length - RIG.rodBase)
    X.crossVectors(arm.aim, FRONT); put(arm.hand, X, arm.aim, FRONT, wrist)
    // the fingers close when the hand holds a plug
    const holds = state.job && state.phase > 0 && state.phase < 4
    arm.open += ((holds ? 0 : RIG.fingerOpen) - arm.open) * (1 - Math.exp(-dt * 22))
    at.copy(wrist).addScaledVector(X, arm.open); put(arm.finger[0], X, arm.aim, FRONT, at)
    at.copy(wrist).addScaledVector(X, -arm.open); X.negate(); Z.copy(FRONT).negate(); put(arm.finger[1], X, arm.aim, Z, at)
  }

  // ---------- the headline, painted on the wall ----------
  const wall = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshPhysicalMaterial({color: INK, roughness: .93, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2}))
  wall.receiveShadow = true; scene.add(wall)
  const painted = new Map()
  function paint(lines) {
    const key = lines.join('|')
    if (painted.has(key)) return painted.get(key)
    const probe = document.createElement('canvas').getContext('2d'); probe.font = `900 100px ${FONT}`
    if ('letterSpacing' in probe) probe.letterSpacing = '-4.5px'
    const w = lines.length > 2 ? 2048 : 4096, em = w * .976 / Math.max(...lines.map(l => probe.measureText(l).width)) * 100, h = Math.ceil(em * (lines.length * .86 + .3))
    const mask = lettering(w, h, x => {
      x.font = `900 ${em}px ${FONT}`; if ('letterSpacing' in x) x.letterSpacing = `${-em * .045}px`
      lines.forEach((l, i) => x.fillText(l, w * .01, em * (.84 + i * .86)))
    })
    painted.set(key, {mask, ratio: h / w}); return painted.get(key)
  }
  function resize() {
    const aspect = camera.aspect, {mask, ratio} = paint(headlinePlace(aspect).lines), place = headlinePlace(aspect, ratio)
    wall.material.alphaMap = mask; wall.material.needsUpdate = true
    wall.scale.set(place.width, place.height, 1); wall.position.set(...place.p)
  }
  resize()
  /** Draws all the lettering again, when its font arrived after the scene had started. The headline's size comes from the font, so it is made again. */
  function letterAgain() {
    for (const texture of letters) texture.userData.again()
    for (const {mask} of painted.values()) mask.dispose()
    painted.clear(); resize(); lettered++
  }

  // ---------- the cards that say what a plug means: an agent and its job, a project, a pull request ----------
  const shown = [null, null], screen = V()
  robot.on(event => {
    if (event.type !== 'plugged') return
    const i = event.side < 0 ? 0 : 1, card = cards[i]
    if (!card) return
    card.querySelector('b').textContent = event.title; card.querySelector('span').textContent = event.text; card.hidden = false
    shown[i] = {at: V(...board.lines.get(event.line).p), born: null, side: event.side}
  })
  function drawCards(clock) {
    const canvas = stage.renderer.domElement, w = canvas.clientWidth, h = canvas.clientHeight
    cards.forEach((card, i) => {
      const s = shown[i]
      if (!s) { card.style.opacity = 0; return }
      s.born ??= clock
      const age = clock - s.born
      if (age >= CARD_SECONDS) { shown[i] = null; card.style.opacity = 0; return }
      screen.copy(s.at).project(camera)
      const at = cardAt({x: (screen.x * .5 + .5) * w, y: (-screen.y * .5 + .5) * h, side: s.side, width: card.offsetWidth, screen: [w, h]})
      if (!at) { card.style.opacity = 0; return }          // the view moved in, and the line is not in the picture
      card.style.transform = `translate(${at[0]}px,${at[1]}px)`
      card.style.opacity = age < CARD_SECONDS - .4 ? 1 : 0
    })
  }

  let frame = 0
  /** Call once a frame, after the robot's step. */
  function update(dt, clock) {
    const pose = robot.pose()
    orbit.rotation.y = -pose.swing
    body.rotation.set(-pose.lean + Math.sin(clock * .8) * .004, pose.twist, pose.roll); head.rotation.set(pose.head.pitch, pose.head.yaw, 0); body.updateWorldMatrix(true, false)
    arms.forEach((arm, i) => drawArm(arm, pose.arms[i], robot.arms[i], dt))
    for (const c of cords) if (!c.still || frame < 3 || frame % 2 === 0) drawCord(c, pose.cords.get(c.id), clock, dt)    // a cord that nobody moves sways at half the rate
    lamps.update(dt, clock)
    drawCards(clock); frame++
  }
  return {update, resize, lamps, letterAgain, /** How many times the lettering has been drawn. */ get lettered() { return lettered }}
}
