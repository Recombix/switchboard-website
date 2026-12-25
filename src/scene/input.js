// What the visitor does: a click on a free line sends the robot there, and each line is also a real button for the
// keyboard and for screen readers. The lines of the AGENTS bay always take a click; the lines of the side bays take one
// while those bays are open, which the page decides. The pointer keeps its arrow over the lines, and it does not move the view.
import {Plane, Raycaster, Vector2, Vector3} from 'three'

const REACH = .3                    // a click counts for the nearest free line within this distance on the panel
const LABEL_EDGE = 8             // a label keeps this far from the borders of the picture, in pixels
const SOCKET = .11                  // the radius of a socket's ring, for the ring that shows the keyboard's place
const STEPS = {ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [1, 0], ArrowDown: [-1, 0]}     // row 0 is the bottom row

/**
 * @param {object} o
 * @param {HTMLCanvasElement} o.canvas
 * @param o.stage the stage: its camera, and whether the scene runs
 * @param o.board the board's state
 * @param o.robot the robot's state
 * @param {{name: string, ry: number}[]} o.bays the bays, from left to right; a bay with a turn is a side bay
 * @param {HTMLElement} o.list the element that gets the buttons: one grid for each bay, with the rows of the bay
 * @param {HTMLElement} o.said the page's live region
 */
export function createInput({canvas, stage, board, robot, bays, list, said}) {
  const ray = new Raycaster(), at = new Vector2(), hit = new Vector3(), v = new Vector3()
  const number = line => Number(line.id.slice(-2))
  let disposed = false, timer = 0, open = false

  // ---------- what the page says ----------
  function say(text) { said.textContent = ''; clearTimeout(timer); timer = setTimeout(() => { said.textContent = text }, 60) }   // the same words twice are said twice
  // The robot plugs a cord in every second or two. The page says only the plugs that the visitor asked for,
  // so that a screen reader is not talked over without end. The robot marks those plugs.
  const ask = line => robot.send(line.id)
  robot.on(event => {
    if (disposed) return
    if (event.type === 'plugged' && event.asked) say(event.said)
    // the side bays went out of the picture before the robot could take a plug for the line
    if (event.type === 'dropped') say(`Line ${number(board.lines.get(event.line))} is out of the picture now, and has no cord`)
  })

  // ---------- the bays ----------
  // For each bay: its lines, the plane of its front, the direction along it, and a grid of buttons.
  const panels = bays.map(bay => {
    const lines = [...board.lines.values()].filter(l => l.bay === bay.name)
    const plane = new Plane().setFromNormalAndCoplanarPoint(new Vector3(Math.sin(bay.ry), 0, Math.cos(bay.ry)), new Vector3(...lines[0].p))
    const grid = document.createElement('div')
    grid.setAttribute('role', 'grid'); grid.setAttribute('aria-label', `Lines of the ${bay.name} bay`)
    if (list.dataset.hint) grid.setAttribute('aria-describedby', list.dataset.hint)
    return {
      name: bay.name, side: bay.ry !== 0, lines, plane, grid, along: [Math.cos(bay.ry) * SOCKET, 0, -Math.sin(bay.ry) * SOCKET],
      place: new Map(lines.map(l => [`${l.row},${l.col}`, l])), rows: Math.max(...lines.map(l => l.row)) + 1, cols: Math.max(...lines.map(l => l.col)) + 1,
      current: null, visited: false,
    }
  })
  const panelOf = line => panels.find(p => p.name === line.bay)
  const shut = panel => panel.side && !open

  // ---------- the pointer ----------
  /** The free line under the pointer, of a bay that is open, if there is one. */
  function pick(event) {
    const r = canvas.getBoundingClientRect()
    at.set((event.clientX - r.left) / r.width * 2 - 1, 1 - (event.clientY - r.top) / r.height * 2)
    ray.setFromCamera(at, stage.camera)
    let best, nearest = REACH
    for (const panel of panels) {
      if (shut(panel) || !ray.ray.intersectPlane(panel.plane, hit)) continue
      for (const line of panel.lines) {
        if (line.cord || line.reservedBy) continue
        const d = Math.hypot(line.p[0] - hit.x, line.p[1] - hit.y, line.p[2] - hit.z)
        if (d < nearest) { nearest = d; best = line }
      }
    }
    return best
  }
  const onClick = event => { const line = stage.running && pick(event); if (line) ask(line) }
  canvas.addEventListener('click', onClick)

  // ---------- the keyboard ----------
  // One button for each line, in a grid with the bay's rows, top row first. Tab reaches each grid once;
  // the arrow keys move between the lines, as the grid pattern for interactive elements says.
  const buttons = new Map()
  function refresh(line) {
    const button = buttons.get(line.id)
    button.textContent = `Line ${number(line)}, ${line.cord ? 'in use' : 'free'}`
    button.setAttribute('aria-disabled', String(Boolean(line.cord)))            // it keeps the focus when its line is taken
  }
  // Tab stops at one line of a grid. Until the keyboard has been in the grid, that is the first free line, top row first.
  const firstFree = panel => [...panel.grid.querySelectorAll('button')].map(b => board.lines.get(b.dataset.line)).find(l => !l.cord && !l.reservedBy) ?? panel.place.get(`${panel.rows - 1},0`)
  function stopAt(line) { const panel = panelOf(line); if (panel.current) panel.current.tabIndex = -1; panel.current = buttons.get(line.id); panel.current.tabIndex = 0 }
  function focusOn(line) { stopAt(line); panelOf(line).current.focus() }
  for (const panel of panels) {
    for (let r = panel.rows - 1; r >= 0; r--) {
      const row = document.createElement('div'); row.setAttribute('role', 'row')
      for (let c = 0; c < panel.cols; c++) {
        const line = panel.place.get(`${r},${c}`), cell = document.createElement('div'), button = document.createElement('button')
        cell.setAttribute('role', 'gridcell'); button.type = 'button'; button.dataset.line = line.id; button.tabIndex = -1
        cell.append(button); row.append(cell); buttons.set(line.id, button); refresh(line)
      }
      panel.grid.append(row)
    }
    panel.grid.hidden = shut(panel)
    list.append(panel.grid); stopAt(firstFree(panel))
  }
  const lineOf = event => board.lines.get(event.target.dataset?.line)
  const onKey = event => {
    const line = lineOf(event), step = STEPS[event.key]
    if (!line || !(step || event.key === 'Home' || event.key === 'End')) return
    event.preventDefault()
    const panel = panelOf(line), to = step ? panel.place.get(`${line.row + step[0]},${line.col + step[1]}`) : panel.place.get(`${line.row},${event.key === 'Home' ? 0 : panel.cols - 1}`)
    if (to) focusOn(to)
  }
  const onPress = event => { const line = lineOf(event); if (line && !ask(line)) say(`Line ${number(line)} is in use`) }
  const onFocus = event => { const line = lineOf(event); if (!line) return; const panel = panelOf(line); panel.visited = true; if (buttons.get(line.id) !== panel.current) stopAt(line) }
  list.addEventListener('keydown', onKey); list.addEventListener('click', onPress); list.addEventListener('focusin', onFocus)
  board.on(event => {
    if (disposed || !buttons.has(event.line)) return
    const line = board.lines.get(event.line), panel = panelOf(line)
    refresh(line)
    if (!panel.visited && board.lines.get(panel.current.dataset.line).cord) stopAt(firstFree(panel))
  })

  return {
    /** Call once a frame: keeps the label and the ring of the focused line on its socket. */
    update() {
      const button = document.activeElement, line = board.lines.get(button?.dataset?.line)
      if (!line || buttons.get(line.id) !== button) return
      const w = canvas.clientWidth, h = canvas.clientHeight, [ax, ay, az] = panelOf(line).along, half = button.offsetWidth / 2
      v.set(line.p[0], line.p[1], line.p[2]).project(stage.camera)
      const x = (v.x + 1) / 2 * w, y = (1 - v.y) / 2 * h
      v.set(line.p[0] + ax, line.p[1] + ay, line.p[2] + az).project(stage.camera)
      // the label of a line at the border of the picture moves inside it; its ring stays on the socket
      const dx = Math.min(w - LABEL_EDGE - half, Math.max(LABEL_EDGE + half, x)) - x
      button.style.setProperty('--x', `${x.toFixed(1)}px`); button.style.setProperty('--y', `${y.toFixed(1)}px`); button.style.setProperty('--dx', `${dx.toFixed(1)}px`)
      button.style.setProperty('--r', `${Math.max(12, ((v.x + 1) / 2 * w - x) * 1.45).toFixed(1)}px`)
    },
    /**
     * Opens or shuts the side bays. Shut, their lines take no click and have no buttons.
     * The keyboard's place moves to the AGENTS bay when its grid goes away.
     */
    sides(on) {
      open = Boolean(on)
      for (const panel of panels) {
        if (!panel.side) continue
        const had = panel.grid.contains(document.activeElement)
        panel.grid.hidden = !open
        if (had && !open) panels.find(p => !p.side)?.current.focus()
      }
    },
    dispose() {
      disposed = true; clearTimeout(timer)
      canvas.removeEventListener('click', onClick)
      list.removeEventListener('keydown', onKey); list.removeEventListener('click', onPress); list.removeEventListener('focusin', onFocus)
      list.replaceChildren(); said.textContent = ''
    },
  }
}
