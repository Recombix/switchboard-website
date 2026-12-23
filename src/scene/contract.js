// The names and limits that the Blender scripts, the model check and the scene all agree on.
export const FILES = {
  robot: ['Head', 'Neck', 'Torso', 'Pelvis', 'Legs', 'Stool', 'ShoulderCap', 'UpperArm', 'Elbow', 'Forearm', 'Rod', 'Hand'],
  board: ['BayAgents', 'BaySide', 'Pillar', 'SocketRing', 'SocketSleeve', 'LampBezel', 'LampDome', 'Plug', 'DeskKey', 'Grommet'],
  room: ['Sweep'],
}
export const MATERIALS = ['cobalt', 'white', 'red', 'graphite', 'rubber', 'pad', 'leather', 'chrome', 'steel', 'brass', 'visor', 'glass', 'hole', 'eye', 'led', 'yellow', 'yellow2', 'face', 'ivory', 'paper']
export const BUDGET = {modelBytes: 2.5e6, textureBytes: 1.8e6, triangles: 800000, sceneCodeGzip: 450e3, firstStillBytes: 400e3}
export const BAYS = [{name: 'PROJECTS', cols: 7}, {name: 'AGENTS', cols: 11}, {name: 'PULL REQUESTS', cols: 7}]
export const ROWS = 5
