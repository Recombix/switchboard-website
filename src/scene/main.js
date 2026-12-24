// Starts the live scene: loads the models, makes the board, the robot, the stage and the view, and runs the frame loop.
import {MathUtils, Vector3} from 'three'
import {within} from '../site/gate-rules.js'
import {loadModels} from './assets.js'
import {createBoard} from './board.js'
import {createInput} from './input.js'
import {createMaterials, seeded} from './materials.js'
import {createRobot} from './robot.js'
import {createStage} from './stage.js'
import {firstScreen} from './stations.js'
import {createView} from './view.js'

/**
 * The still shows the scene after this many seconds from a fixed start. The live scene starts at the same moment,
 * so that the still comes to life without a jump.
 */
export const STILL_AT = 6

const {clamp, lerp} = MathUtils, ease = t => t * t * (3 - 2 * t)

// The camera goes between the wide station and the near one, and shifts a little with the pointer.
function createRig(camera) {
  const look = new Vector3()
  let want = 0, near = 0, mx = 0, my = 0, px = 0, py = 0
  function update(dt) {
    near += (want - near) * (1 - Math.exp(-dt * 2.8)); px += (mx - px) * (1 - Math.exp(-dt * 3.1)); py += (my - py) * (1 - Math.exp(-dt * 3.1))
    const {wide, near: close} = firstScreen(camera.aspect), n = ease(clamp(near, 0, 1)), at = (a, b, i) => lerp(a[i], b[i], n)
    if (camera.fov !== wide.fov) { camera.fov = wide.fov; camera.updateProjectionMatrix() }
    camera.position.set(at(wide.p, close.p, 0) + px * .55, at(wide.p, close.p, 1) - py * .25, at(wide.p, close.p, 2))
    look.set(at(wide.look, close.look, 0), at(wide.look, close.look, 1), at(wide.look, close.look, 2)); camera.lookAt(look); camera.updateMatrixWorld()
  }
  return {
    update,
    /** Moves in over the robot's shoulder, or back. */
    near(on) { want = on ? 1 : 0 },
    /** Where the pointer is in the window, from -1 to 1 each way. */
    point(x, y) { mx = clamp(x, -1, 1); my = clamp(y, -1, 1) },
  }
}

/**
 * @param {HTMLCanvasElement} canvas it must have its size on the page already
 * @param {{seat: HTMLElement, cards: HTMLElement[], list: HTMLElement, said: HTMLElement}} ui the page's elements that the scene fills
 * @param {{signal?: AbortSignal, onSlow?: () => void, frozen?: boolean}} [options] frozen: draw the still's frame and do not run
 * @returns {Promise<{pause(): void, resume(): void, near(on: boolean): void, dispose(): void}>}
 */
export async function startLive(canvas, ui, {signal, onSlow, frozen = false} = {}) {
  const materials = createMaterials()
  // a font that does not arrive is not a reason to stay on the still: the lettering is then drawn in the system font
  const font = face => document.fonts.load(face).catch(() => {})
  const [{parts, layout}] = await Promise.all([loadModels(materials, {signal}), font('900 100px Overpass'), font('800 40px Overpass')])
  signal?.throwIfAborted()

  // the same start on every visit, and then chance
  const fixed = seeded(5); let live = false
  const random = () => live ? Math.random() : fixed()
  const board = createBoard(layout), robot = createRobot(board, layout, {random})
  // a cord of a side bay stays in the line that the layout gives it; a cord of the AGENTS bay starts in a line on its own side
  for (const c of layout.cords) {
    if (c.line) { board.plug(c.id, c.line); continue }
    const free = board.free('AGENTS').filter(id => { const x = board.lines.get(id).p[0]; return Math.sign(x + .001 * c.side) === c.side && Math.abs(x) < 1.7 })
    board.plug(c.id, free[Math.floor(random() * free.length)])
  }
  let plugged = 0
  robot.on(event => { if (event.type === 'plugged') plugged++ })

  const stage = createStage(canvas, {onSlow, grain: !frozen})
  let seated = false
  const rig = createRig(stage.camera)
  const onSeat = () => { seated = !seated; rig.near(seated); ui.seat.textContent = seated ? 'Step back' : 'Sit at the board'; document.body.classList.toggle('near', seated) }
  let onResize = () => {}, input = null
  function dispose() {
    stage.dispose(); input?.dispose(); removeEventListener('resize', onResize); ui.seat.removeEventListener('click', onSeat)
    if (seated) onSeat()
    for (const card of ui.cards) card.hidden = true
    delete window.__exchange
  }
  try {
    const view = createView({stage, parts, layout, board, robot, materials, cards: ui.cards})
    const tick = (dt, clock) => { robot.step(dt); rig.update(dt); view.update(dt, clock); input?.update() }
    stage.each(tick)
    if (!frozen) input = createInput({canvas, stage, board, robot, rig, list: ui.list, said: ui.said})
    onResize = () => { view.resize(); if (!stage.running) { tick(0, stage.clock); stage.render() } }   // the stage has set the new size already
    addEventListener('resize', onResize); ui.seat.addEventListener('click', onSeat)
    stage.size(); view.resize()
    stage.advance(STILL_AT); live = true
    // The programs are made off the main thread where the browser can. This wait never ends when the browser takes
    // the 3D context away in the middle of it, so it also ends with the signal.
    await within(stage.renderer.compileAsync(stage.scene, stage.camera), signal)
    signal?.throwIfAborted()
    stage.render()
    if (!frozen) stage.start()
    // for the tests and the stills script
    window.__exchange = {
      board, robot, stage, view, rig, layout, get plugged() { return plugged },
      /** The frame as a picture of a given size, as a data URL. The stills script draws at twice the size, so that this makes each pixel from four. */
      snapshot(type, quality, width, height) {
        tick(0, stage.clock); stage.render()
        const out = document.createElement('canvas'), pen = out.getContext('2d')
        out.width = width; out.height = height; pen.imageSmoothingQuality = 'high'; pen.drawImage(canvas, 0, 0, width, height)
        return out.toDataURL(type, quality)
      },
    }
  } catch (error) { dispose(); throw error }

  return {pause: () => stage.stop(), resume: () => stage.start(), near: on => { if (Boolean(on) !== seated) onSeat() }, dispose}
}
