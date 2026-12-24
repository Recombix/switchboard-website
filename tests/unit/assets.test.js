// The model files, decoded the way the page decodes them.
import {readFileSync} from 'node:fs'
import {expect, it} from 'vitest'
import {gunzip, parseModel} from '../../src/scene/assets.js'
import {FILES, MATERIALS, MODEL_FILE} from '../../src/scene/contract.js'

for (const [file, names] of Object.entries(FILES)) it(`${MODEL_FILE(file)} decodes, and holds every part with the page's materials`, async () => {
  const bytes = readFileSync('public/models/' + MODEL_FILE(file))
  const parts = await parseModel(await gunzip(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)))
  for (const name of names) {
    const part = parts.get(name); expect(part, name).toBeTruthy()
    expect(part.position.length() + part.rotation.x + part.rotation.y + part.rotation.z, `${name} has no transform`).toBe(0)
    let meshes = 0
    part.traverse(o => {
      if (!o.isMesh) return
      meshes++
      expect(MATERIALS, `${name} material`).toContain(o.material.name)
      expect(o.geometry.attributes.position.array).toBeInstanceOf(Float32Array)
      expect(o.geometry.attributes.uv, `${name} texture coordinates`).toBeTruthy()
      expect(o.geometry.attributes.normal, `${name} normals`).toBeTruthy()
    })
    expect(meshes, `${name} meshes`).toBeGreaterThan(0)
  }
})
it('passes bytes through that are not gzip', async () => {
  const plain = new TextEncoder().encode('glTF....').buffer
  expect(await gunzip(plain)).toBe(plain)
})
