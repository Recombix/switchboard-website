// Loads the model files, their baked shadow textures and the layout.
import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import {FILES, MODEL_FILE, SHADOW_FILE} from './contract.js'
import {withShadow} from './materials.js'

/** The bytes of a model file as the 3D loader needs them. The files are stored with gzip; a server may also have undone it. */
export async function gunzip(buffer) {
  const head = new Uint8Array(buffer, 0, 2)
  if (head[0] !== 0x1f || head[1] !== 0x8b) return buffer
  return new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}

/** The parts of one model file, by name. */
export async function parseModel(buffer) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const gltf = await new Promise((done, fail) => loader.parse(buffer, '', done, fail))
  return new Map(gltf.scene.children.map(part => [part.name, part]))
}

/**
 * Loads everything the scene draws.
 * @param materials the material library (createMaterials)
 * @param {{base?: string, signal?: AbortSignal}} [options] signal stops the downloads, for the caller's time limit
 * @returns {Promise<{parts: Map<string, import('three').Object3D>, layout: object}>} each part's meshes carry the
 *   page's materials, with the baked shadow texture of the part's file
 * @throws Error('models: <file> <status>') when a file does not load, and the signal's reason when it stops the load
 */
export async function loadModels(materials, {base = '/models/', signal} = {}) {
  const get = async file => {
    const r = await fetch(base + file, {signal})
    if (!r.ok) throw new Error(`models: ${file} ${r.status}`)
    return r
  }
  const shadow = async file => {
    const t = new T.Texture(await createImageBitmap(await (await get(file)).blob(), {colorSpaceConversion: 'none'}))
    t.flipY = false; t.anisotropy = 8; t.needsUpdate = true          // a model's texture coordinates start at the top
    return t
  }
  const names = Object.keys(FILES)
  const [layout, ...loaded] = await Promise.all([
    get('layout.json').then(r => r.json()),
    ...names.map(async name => {
      const [model, texture] = await Promise.all([get(MODEL_FILE(name)).then(r => r.arrayBuffer()).then(gunzip).then(parseModel), shadow(SHADOW_FILE(name))])
      return {name, model, texture}
    }),
  ])
  const parts = new Map()
  for (const {name, model, texture} of loaded) {
    for (const part of FILES[name]) {
      const object = model.get(part)
      if (!object) throw new Error(`models: ${MODEL_FILE(name)} has no part ${part}`)
      object.traverse(o => {
        if (!o.isMesh) return
        const own = materials[o.material.name]
        if (!own) throw new Error(`models: ${part} uses the unknown material ${o.material.name}`)
        o.material = withShadow(own, texture); o.castShadow = o.receiveShadow = true
      })
      object.removeFromParent(); parts.set(part, object)
    }
  }
  return {parts, layout}
}
