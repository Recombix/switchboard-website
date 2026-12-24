// Checks the model files against the contract and the budgets: node scripts/check-models.mjs [--partial]
// --partial skips a model file that is not built yet.
import {existsSync, readFileSync, statSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {BUDGET, FILES, MATERIALS, MODEL_FILE, SHADOW_FILE} from '../src/scene/contract.js'

const DIR = 'public/models/', partial = process.argv.includes('--partial'), errors = []
const fail = message => errors.push(message)

/** The JSON part of a .glb: a 12-byte header, then the first chunk's length, its type and the JSON. */
function gltf(bytes) {
  if (bytes.toString('latin1', 0, 4) !== 'glTF') throw new Error('not a glb file')
  return JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
}

const layout = JSON.parse(readFileSync(DIR + 'layout.json', 'utf8'))
const ids = new Set(layout.sockets.map(s => s.id))
if (layout.sockets.length !== 125 || ids.size !== 125) fail(`layout.json: ${layout.sockets.length} sockets, ${ids.size} different ids; 125 of each are needed`)
if (layout.cords.length !== 14) fail(`layout.json: ${layout.cords.length} cords; 14 are needed`)

// how many times the page draws each part
const times = {BaySide: 2, Pillar: layout.pillars.length, SocketRing: 125, SocketSleeve: 125, LampBezel: 125, LampDome: 250, DeskKey: layout.keys.length,
  Grommet: layout.cords.length, Plug: layout.cords.length, ShoulderCap: 2, UpperArm: 2, Elbow: 2, Forearm: 2, Rod: 2, Hand: 2, Finger: 4}

let modelBytes = 0, textureBytes = 0, triangles = 0, drawn = 0
for (const [file, names] of Object.entries(FILES)) {
  const path = DIR + MODEL_FILE(file), shadow = DIR + SHADOW_FILE(file)
  if (!existsSync(path)) { if (!partial) fail(`${path} is missing`); continue }
  if (!existsSync(shadow)) { fail(`${shadow} is missing`); continue }
  modelBytes += statSync(path).size; textureBytes += statSync(shadow).size
  const json = gltf(gunzipSync(readFileSync(path)))
  const nodes = new Map(json.nodes.map(n => [n.name, n]))
  for (const name of names) if (!nodes.has(name)) fail(`${path}: the part ${name} is missing`)
  for (const m of json.materials ?? []) if (!MATERIALS.includes(m.name)) fail(`${path}: the material ${m.name} is not in the contract`)
  for (const node of json.nodes) {
    if (node.mesh === undefined) continue
    if (node.scale || node.rotation || node.translation || node.matrix) fail(`${path}: the part ${node.name} has a transform; the page expects none`)
    let n = 0
    for (const p of json.meshes[node.mesh].primitives) {
      if (p.attributes.TEXCOORD_0 === undefined) fail(`${path}: ${node.name} has no texture coordinates for its shadow texture`)
      n += json.accessors[p.indices].count / 3
    }
    triangles += n; drawn += n * (times[node.name] ?? 1)
  }
}
if (modelBytes > BUDGET.modelBytes) fail(`models: ${modelBytes} bytes; the budget is ${BUDGET.modelBytes}`)
if (textureBytes > BUDGET.textureBytes) fail(`shadow textures: ${textureBytes} bytes; the budget is ${BUDGET.textureBytes}`)
if (drawn > BUDGET.triangles) fail(`the page would draw ${drawn} triangles; the budget is ${BUDGET.triangles}`)

if (errors.length) { for (const e of errors) console.error('FAIL ' + e); process.exit(1) }
const kb = n => Math.round(n / 1000)
console.log(`models OK: ${triangles} triangles in the files, ${drawn} drawn, ${kb(modelBytes)} KB models, ${kb(textureBytes)} KB textures`)
