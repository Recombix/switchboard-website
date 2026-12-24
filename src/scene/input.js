// What the visitor does: a click on a free line of the AGENTS bay sends the robot there, the view shifts a little
// with the pointer, and each line is also a real button for the keyboard and for screen readers.
import {Plane, Raycaster, Vector2, Vector3} from 'three'

const REACH = .3                    // a click counts for the nearest free line within this distance on the panel
const SOCKET = .11                  // the radius of a socket's ring, for the ring that shows the keyboard's place
const STEPS = {ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, 0], ArrowDown: [-1, 0]}     // row 0 is the bottom row

/**
 * @param {object} o
 * @param {HTMLCanvasElement} o.canvas
 * @param o.stage the stage: its camera, and whether the scene runs
 * @param o.board the board's state
 * @param o.robot the robot's state
 * @param o.rig the camera rig (point)
 * @param {HTMLElement} o.list the element that gets the buttons, as a grid with the rows of the bay
 * @param {HTMLElement} o.said the page's live region
 */
export function createInput({canvas, stage, board, robot, rig, list, said}) {
  const ray = new Raycaster(), at = new Vector2(), hit = new Vector3(), v = new Vector3()
  const agents = [...board.lines.values()].filter(l => l.bay === 'AGENTS')
  const panel = new Plane(new Vector3(0, 0, 1), -agents[0].p[2])
  const number = line => Number(line.id.slice(-2))
  let disposed = false, timer = 0

  // ---------- what the page says ----------
  function say(text) { said.textContent = ''; clearTimeout(timer); timer = setTimeout(() => { said.textContent = text }, 60) }   // the same words twice are said twice
  // The robot plugs a cord in every second or two. The page says only the plugs that the visitor asked for,
  // so that a screen reader is not talked over without end. The robot marks those plugs.
  const ask = line => robot.send(line.id)
  robot.on(event => { if (!disposed && event.type === 'plugged' && event.asked) say(`${event.agent} started ${event.job} on line ${number(board.lines.get(event.line))}`) })

  // ---------- the pointer ----------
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
  const onClick = event => { const line = stage.running && pick(event); if (line) ask(line) }
  const onHover = event => { canvas.style.cursor = stage.running && pick(event) ? 'pointer' : '' }
  const onPoint = event => rig.point(event.clientX / innerWidth * 2 - 1, event.clientY / innerHeight * 2 - 1)
  canvas.addEventListener('click', onClick); canvas.addEventListener('pointermove', onHover); addEventListener('pointermove', onPoint)

  // ---------- the keyboard ----------
  // One button for each line, in a grid with the bay's rows, top row first. Tab reaches the grid once;
  // the arrow keys move between the lines, as the grid pattern for interactive elements says.
  const buttons = new Map(), place = new Map(agents.map(l => [`${l.row},${l.col}`, l]))
  const rows = Math.max(...agents.map(l => l.row)) + 1, cols = Math.max(...agents.map(l => l.col)) + 1
  function refresh(line) {
    const button = buttons.get(line.id)
    button.textContent = `Line ${number(line)}, ${line.cord ? 'in use' : 'free'}`
    button.setAttribute('aria-disabled', String(Boolean(line.cord)))            // it keeps the focus when its line is taken
  }
  for (let r = rows - 1; r >= 0; r--) {
    const row = document.createElement('div'); row.setAttribute('role', 'row')
    for (let c = 0; c < cols; c++) {
      const line = place.get(`${r},${c}`), cell = document.createElement('div'), button = document.createElement('button')
      cell.setAttribute('role', 'gridcell'); button.type = 'button'; button.dataset.line = line.id; button.tabIndex = -1
      cell.append(button); row.append(cell); buttons.set(line.id, button); refresh(line)
    }
    list.append(row)
  }
  // Tab stops at one line. Until the keyboard has been in the grid, that is the first free line, top row first.
  const firstFree = () => [...buttons.keys()].map(id => board.lines.get(id)).find(l => !l.cord && !l.reservedBy) ?? place.get(`${rows - 1},0`)
  let current = buttons.get(firstFree().id), visited = false; current.tabIndex = 0
  function stopAt(line) { current.tabIndex = -1; current = buttons.get(line.id); current.tabIndex = 0 }
  function focusOn(line) { stopAt(line); current.focus() }
  const lineOf = event => board.lines.get(event.target.dataset?.line)
  const onKey = event => {
    const line = lineOf(event), step = STEPS[event.key]
    if (!line || !(step || event.key === 'Home' || event.key === 'End')) return
    event.preventDefault()
    const to = step ? place.get(`${line.row + step[0]},${line.col + step[1]}`) : place.get(`${line.row},${event.key === 'Home' ? 0 : cols - 1}`)
    if (to) focusOn(to)
  }
  const onPress = event => { const line = lineOf(event); if (line && !ask(line)) say(`Line ${number(line)} is in use`) }
  const onFocus = event => { const line = lineOf(event); visited = true; if (line && buttons.get(line.id) !== current) stopAt(line) }
  list.addEventListener('keydown', onKey); list.addEventListener('click', onPress); list.addEventListener('focusin', onFocus)
  board.on(event => {
    if (disposed || !buttons.has(event.line)) return
    refresh(board.lines.get(event.line))
    if (!visited && board.lines.get(current.dataset.line).cord) stopAt(firstFree())
  })

  return {
    /** Call once a frame: keeps the label and the ring of the focused line on its socket. */
    update() {
      if (document.activeElement !== current) return
      const line = board.lines.get(current.dataset.line), w = canvas.clientWidth, h = canvas.clientHeight
      v.set(line.p[0], line.p[1], line.p[2]).project(stage.camera)
      const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h
      v.set(line.p[0] + SOCKET, line.p[1], line.p[2]).project(stage.camera)
      current.style.setProperty('--x', `${x.toFixed(1)}px`); current.style.setProperty('--y', `${y.toFixed(1)}px`)
      current.style.setProperty('--r', `${Math.max(12, ((v.x + 1) / 2 * w - x) * 1.45).toFixed(1)}px`)
    },
    dispose() {
      disposed = true; clearTimeout(timer)
      canvas.removeEventListener('click', onClick); canvas.removeEventListener('pointermove', onHover); removeEventListener('pointermove', onPoint)
      list.removeEventListener('keydown', onKey); list.removeEventListener('click', onPress); list.removeEventListener('focusin', onFocus)
      canvas.style.cursor = ''; list.replaceChildren(); said.textContent = ''
    },
  }
}
