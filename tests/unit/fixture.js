// A layout with the same numbers as public/models/layout.json, built without Blender.
import {BAYS, ROWS} from '../../src/scene/contract.js'

export function layout() {
  const sockets = [], cords = [], bays = []
  const at = {PROJECTS: [-3.86, 0.74, 0.47, 3.3], AGENTS: [0, 0, 0, 4.7], 'PULL REQUESTS': [3.86, 0.74, -0.47, 3.3]}
  for (const {name, cols} of BAYS) {
    const [bx, bz, ry, w] = at[name], span = w - 0.5
    bays.push({name, p: [bx, 0, bz], ry, width: w, cols})
    for (let r = 0, n = 1; r < ROWS; r++) for (let c = 0; c < cols; c++, n++) {
      const lx = (c - (cols - 1) / 2) * span / (cols - 1)
      sockets.push({
        id: `${name}-${String(n).padStart(2, '0')}`, bay: name, row: r, col: c,
        p: [bx + lx * Math.cos(ry) + 0.015 * Math.sin(ry), 1.62 + r * 0.44, bz - lx * Math.sin(ry) + 0.015 * Math.cos(ry)],
        q: [0, Math.sin(ry / 2), 0, Math.cos(ry / 2)],
      })
    }
  }
  for (let i = 0; i < 6; i++) {
    const s = i % 2 ? 1 : -1
    cords.push({id: `c${i + 1}`, bay: 'AGENTS', side: s, base: [s * (0.35 + Math.floor(i / 2) * 0.62), 1.07, 0.78], colour: '#c81e10'})
  }
  // the cords of the side bays start in lines that the layout names
  for (const {name, cols} of BAYS) {
    if (name === 'AGENTS') continue
    const [bx, bz, ry] = at[name]
    for (const [lx, row, col] of [[-1.05, 3, 1], [-0.35, 1, 2], [0.35, 4, 4], [1.05, 2, 5]]) {
      cords.push({
        id: `c${cords.length + 1}`, bay: name, side: lx < 0 ? -1 : 1, colour: '#c81e10', line: `${name}-${String(row * cols + col + 1).padStart(2, '0')}`,
        base: [bx + lx * Math.cos(ry) + 0.78 * Math.sin(ry), 1.07, bz - lx * Math.sin(ry) + 0.78 * Math.cos(ry)],
      })
    }
  }
  return {bays, sockets, cords, robot: {seat: [0, 0, 1.72], hip: 0.62, shoulders: [[-0.72, 1.5, -0.03], [0.72, 1.5, -0.03]], upper: 0.95, fore: 0.92, extend: 0.9, grip: [0, 0, 0.24]}}
}
