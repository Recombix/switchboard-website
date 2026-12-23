// The material library. The model files name their materials; the page makes the real ones here, by the same names.
import * as T from 'three'

/** A texture drawn on a canvas. */
export function drawn(w, h, draw, {srgb = false, repeat} = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  if (srgb) t.colorSpace = T.SRGBColorSpace
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat) }
  t.anisotropy = 8
  return t
}

// grey noise in several sizes, laid over each other. The random source has a seed, so that a still is the same on every run.
function noise(x, w, h, base, layers, random) {
  x.fillStyle = `rgb(${base},${base},${base})`; x.fillRect(0, 0, w, h)
  for (const [n, a] of layers) {
    const t = document.createElement('canvas'); t.width = t.height = n
    const tx = t.getContext('2d'), d = tx.createImageData(n, n)
    for (let i = 0; i < n * n; i++) { const v = random() * 255; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255 }
    tx.putImageData(d, 0, 0); x.globalAlpha = a; x.drawImage(t, 0, 0, w, h)
  }
  x.globalAlpha = 1
}

export function seeded(seed = 11) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647 }

/** One material for each name in the contract, and the few that only the page uses. */
export function createMaterials() {
  const random = seeded(7)
  const smudge = drawn(512, 512, (x, w, h) => noise(x, w, h, 150, [[6, .5], [24, .4], [96, .3], [512, .22]], random), {repeat: [5, 5]})   // uneven gloss
  const grain = drawn(256, 256, (x, w, h) => noise(x, w, h, 128, [[64, .4], [256, .6]], random), {repeat: [14, 14]})                      // leather, rubber
  const braid = drawn(64, 64, (x, w, h) => {
    x.fillStyle = '#777'; x.fillRect(0, 0, w, h); x.lineWidth = 7; x.lineCap = 'round'
    for (const [c, d] of [['#fff', 1], ['#222', -1]]) { x.strokeStyle = c; for (let i = -64; i < 128; i += 16) { x.beginPath(); x.moveTo(i, d > 0 ? 0 : 64); x.lineTo(i + 64, d > 0 ? 64 : 0); x.stroke() } }
  }, {repeat: [46, 3]})
  const P = (color, o = {}) => new T.MeshPhysicalMaterial({color, ...o})
  const enamel = (c, o = {}) => P(c, {roughness: .46, roughnessMap: smudge, clearcoat: 1, clearcoatRoughness: .07, ...o})
  const glow = (r, g, b) => new T.MeshBasicMaterial({color: new T.Color(r, g, b)})
  const m = {
    paper: P('#f7c41c', {roughness: .93}),
    yellow: enamel('#f4b400'), yellow2: enamel('#e39a00'), face: enamel('#f6ba0a'),
    ivory: P('#efe5cf', {roughness: .42, roughnessMap: smudge, clearcoat: .5, clearcoatRoughness: .15}),
    cobalt: enamel('#0a30a8', {roughness: .38, clearcoatRoughness: .04}),
    white: enamel('#ece6d8', {roughness: .4, clearcoatRoughness: .05}),
    red: enamel('#d3200f', {roughness: .4}),
    leather: P('#b81b10', {roughness: .58, bumpMap: grain, bumpScale: .6, sheen: .4, sheenRoughness: .5, sheenColor: new T.Color('#ff8a70')}),
    pad: P('#161312', {roughness: .62, bumpMap: grain, bumpScale: .5, sheen: .3, sheenRoughness: .5, sheenColor: new T.Color('#6b625c')}),
    graphite: P('#1d1e21', {roughness: .5, metalness: .7, roughnessMap: smudge}),
    rubber: P('#0d0d0e', {roughness: .92, bumpMap: grain, bumpScale: .3}),
    chrome: P('#ffffff', {roughness: .07, metalness: 1}),
    steel: P('#cfd0cf', {roughness: .28, metalness: 1, roughnessMap: smudge}),
    brass: P('#d0a244', {roughness: .3, metalness: 1, roughnessMap: smudge}),
    hole: P('#050404', {roughness: .9, side: T.DoubleSide}),
    glass: P('#6b2c00', {roughness: .08, clearcoat: 1, clearcoatRoughness: .03}),
    visor: P('#050608', {roughness: .06, clearcoat: 1, clearcoatRoughness: .02}),
    eye: glow(2.3, 3.1, 3.8), led: glow(.6, 6, 2),
    lit: glow(14, 8.4, 3.6),                           // a lamp that is on
  }
  for (const [name, material] of Object.entries(m)) material.name = name
  /** The cloth of a cord, and the glossy shell of its plug, in the cord's colour. */
  m.cloth = colour => P(colour, {roughness: .9, bumpMap: braid, bumpScale: 1.5, sheen: .7, sheenRoughness: .55, sheenColor: new T.Color(colour).lerp(new T.Color('#fff'), .45)})
  m.shell = colour => P(colour, {roughness: .22, clearcoat: .8, clearcoatRoughness: .1})
  return m
}

/** The same material with a baked shadow texture. Materials that give their own light take none. */
export function withShadow(material, texture) {
  const m = material.clone(); m.name = material.name
  if (m.isMeshStandardMaterial && texture) { m.aoMap = texture; m.aoMapIntensity = 1 }
  return m
}
