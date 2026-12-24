// The names and limits that the Blender scripts, the model check and the scene all agree on.
export const FILES = {
  robot: ['Head', 'Neck', 'Torso', 'Pelvis', 'Legs', 'Stool', 'ShoulderCap', 'UpperArm', 'Elbow', 'Forearm', 'Rod', 'Hand', 'Finger', 'Label'],
  board: ['BayAgents', 'BaySide', 'Pillar', 'SocketRing', 'SocketSleeve', 'LampBezel', 'LampDome', 'Plug', 'DeskKey', 'Grommet'],
  room: ['Sweep'],
}
export const MATERIALS = ['cobalt', 'white', 'red', 'graphite', 'rubber', 'pad', 'leather', 'chrome', 'steel', 'brass', 'visor', 'glass', 'hole', 'eye', 'led', 'yellow', 'yellow2', 'face', 'ivory', 'paper']
// pageCodeGzip keeps the scene out of the page's own script: the scene code loads after the still and never blocks the page
export const BUDGET = {modelBytes: 2.5e6, textureBytes: 1.8e6, triangles: 800000, sceneCodeGzip: 450e3, firstStillBytes: 400e3, pageCodeGzip: 15e3}
// A model file is public/models/<name>.glb.gz, and its baked shadow texture is <name>_ao.webp.
export const MODEL_FILE = name => `${name}.glb.gz`
export const SHADOW_FILE = name => `${name}_ao.webp`
export const BAYS = [{name: 'PROJECTS', cols: 7}, {name: 'AGENTS', cols: 11}, {name: 'PULL REQUESTS', cols: 7}]
export const ROWS = 5
