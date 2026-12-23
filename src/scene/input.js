// What the visitor does with the pointer: a click on a free line of the AGENTS bay sends the robot there,
// and the view shifts a little with the pointer.
import {Plane, Raycaster, Vector2, Vector3} from 'three'

const REACH = .3                    // a click counts for the nearest free line within this distance on the panel

/**
 * @param {object} o
 * @param {HTMLCanvasElement} o.canvas
 * @param o.stage the stage: its camera, and whether the scene runs
 * @param o.board the board's state
 * @param o.robot the robot's state
 * @param o.rig the camera rig (point)
 */
export function createInput({canvas, stage, board, robot, rig}) {
  const ray = new Raycaster(), at = new Vector2(), hit = new Vector3()
  const agents = [...board.lines.values()].filter(l => l.bay === 'AGENTS')
  const panel = new Plane(new Vector3(0, 0, 1), -agents[0].p[2])

  /** The free line of the AGENTS bay under the pointer, if there is one. */
  function pick(event) {
    const r = canvas.getBoundingClientRect()
    at.set((event.clientX - r.left) / r.width * 2 - 1, 1 - (event.clientY - r.top) / r.height * 2)
    ray.setFromCamera(at, stage.camera)
    if (!ray.ray.intersectPlane(panel, hit)) return undefined
    let best, nearest = REACH
    for (const line of agents) {
      if (line.cord || line.reservedBy) continue
      const d = Math.hypot(line.p[0] - hit.x, line.p[1] - hit.y)
      if (d < nearest) { nearest = d; best = line }
    }
    return best
  }
  const onClick = event => { const line = stage.running && pick(event); if (line) robot.send(line.id) }
  const onHover = event => { canvas.style.cursor = stage.running && pick(event) ? 'pointer' : '' }
  const onPoint = event => rig.point(event.clientX / innerWidth * 2 - 1, event.clientY / innerHeight * 2 - 1)
  canvas.addEventListener('click', onClick); canvas.addEventListener('pointermove', onHover); addEventListener('pointermove', onPoint)

  return {
    dispose() { canvas.removeEventListener('click', onClick); canvas.removeEventListener('pointermove', onHover); removeEventListener('pointermove', onPoint); canvas.style.cursor = '' },
  }
}
