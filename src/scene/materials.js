// The material library. The model files name their materials; the page makes the real ones here, by the same names.
import * as T from 'three'

/** A texture drawn on a canvas. `texture.userData.again()` draws it again, for lettering whose font arrives late. */
export function drawn(w, h, draw, {srgb = false, repeat} = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new T.CanvasTexture(c)
  t.userData.again = () => { draw(c.getContext('2d'), w, h); t.needsUpdate = true }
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

/**
 * Smooth noise that repeats: values from 0 to 1 on a grid of cells by cells, with a smooth curve between them.
 * @returns {(x: number, y: number) => number} x and y in cells
 */
export function smoothNoise(cells, random) {
  const grid = Float32Array.from({length: cells * cells}, random), at = (i, j) => grid[((j % cells + cells) % cells) * cells + (i % cells + cells) % cells]
  const fade = t => t * t * t * (t * (t * 6 - 15) + 10)
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), u = fade(x - i), v = fade(y - j)
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
  }
}

/** A texture from a function of each pixel's place, from 0 to 1 each way, that gives the pixel's red, green and blue from 0 to 1. */
function computed(size, pixel, {repeat} = {}) {
  return drawn(size, size, x => {
    const d = x.createImageData(size, size)
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const [r, g, b] = pixel(i / size, j / size), k = (j * size + i) * 4
      d.data[k] = r * 255; d.data[k + 1] = g * 255; d.data[k + 2] = b * 255; d.data[k + 3] = 255
    }
    x.putImageData(d, 0, 0)
  }, {repeat})
}

/** How far the clear coat of the paint leans from the surface under it, as a slope. Sprayed paint on pressed metal is never flat. */
export const WAVES = .028
/** How much of a baked shadow also takes away the light of the lamps of the studio, from 0 to 1. */
export const CAVITY = .7

/** One material for each name in the contract, and the few that only the page uses. */
export function createMaterials() {
  const random = seeded(7)
  const smudge = drawn(512, 512, (x, w, h) => noise(x, w, h, 150, [[6, .5], [24, .4], [96, .3], [512, .22]], random), {repeat: [5, 5]})   // uneven gloss
  const grain = drawn(256, 256, (x, w, h) => noise(x, w, h, 128, [[64, .4], [256, .6]], random), {repeat: [14, 14]})                      // leather, rubber
  const braid = drawn(64, 64, (x, w, h) => {
    x.fillStyle = '#777'; x.fillRect(0, 0, w, h); x.lineWidth = 7; x.lineCap = 'round'
    for (const [c, d] of [['#fff', 1], ['#222', -1]]) { x.strokeStyle = c; for (let i = -64; i < 128; i += 16) { x.beginPath(); x.moveTo(i, d > 0 ? 0 : 64); x.lineTo(i + 64, d > 0 ? 64 : 0); x.stroke() } }
  }, {repeat: [46, 3]})
  // the clear coat: slow waves in its surface, and places where hands have dulled it
  const wave = [smoothNoise(6, random), smoothNoise(17, random)], height = (u, v) => wave[0](u * 6, v * 6) + .3 * wave[1](u * 17, v * 17), e = 1 / 256
  const waves = computed(256, (u, v) => {
    const sx = (height(u + e, v) - height(u - e, v)) / (12 * e) * WAVES, sy = (height(u, v + e) - height(u, v - e)) / (12 * e) * WAVES, n = 1 / Math.hypot(sx, sy, 1)
    return [.5 - sx * n * .5, .5 - sy * n * .5, .5 + n * .5]
  }, {repeat: [9, 9]})
  const dull = [smoothNoise(5, random), smoothNoise(23, random)]
  const prints = computed(256, (u, v) => {
    const blot = Math.max(0, dull[0](u * 5, v * 5) * 1.6 - .78) * (.6 + .8 * dull[1](u * 23, v * 23)), g = Math.min(1, .3 + blot * 2.2)
    return [g, g, g]
  }, {repeat: [4, 4]})
  const P = (color, o = {}) => new T.MeshPhysicalMaterial({color, ...o})
  const enamel = (c, o = {}) => {
    const {clearcoatRoughness = .07, ...rest} = o
    // the map takes the clear coat from a third of this where it is clean to all of it where it is dull
    return P(c, {roughness: .46, roughnessMap: smudge, clearcoat: 1, clearcoatRoughness: clearcoatRoughness * 3.3, clearcoatRoughnessMap: prints, clearcoatNormalMap: waves, ...rest})
  }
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

/**
 * The 3D library takes a baked shadow away from the light of the sky only. Where two parts meet, the lamps of the studio
 * do not reach either, so a part of the baked shadow is also taken from their light: from what the surface, its clear
 * coat and its cloth give back of it.
 */
export function deepen(shader) {
  shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', /* glsl */`#include <aomap_fragment>
    #ifdef USE_AOMAP
      float cavity = mix( 1., ambientOcclusion, ${CAVITY.toFixed(3)} );
      reflectedLight.directDiffuse *= cavity; reflectedLight.directSpecular *= cavity;
      #ifdef USE_CLEARCOAT
        clearcoatSpecularDirect *= cavity;
      #endif
      #ifdef USE_SHEEN
        sheenSpecularDirect *= cavity;
      #endif
    #endif`)
}

/** A copy of a material that the scene changes for one part. The 3D library's own copy loses the change to its shader. */
export function alike(material) {
  const m = material.clone(); m.name = material.name; m.onBeforeCompile = material.onBeforeCompile
  return m
}

/** The same material with a baked shadow texture. Materials that give their own light take none. */
export function withShadow(material, texture) {
  const m = material.clone(); m.name = material.name
  if (m.isMeshStandardMaterial && texture) { m.aoMap = texture; m.aoMapIntensity = 1; m.onBeforeCompile = deepen }
  return m
}
