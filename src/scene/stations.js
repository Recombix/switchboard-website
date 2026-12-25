// Where the camera stands on the first screen, and where the headline is painted on the wall.
// The numbers depend on the window's shape (aspect = width / height), so that the robot, the AGENTS bay and the
// headline are in the picture in a wide window and in a tall one.
import {PerspectiveCamera, Vector3} from 'three'

export const WALL_Z = -4.2
const WIDE = 1.2                                    // from this aspect up, the wide layout is used
const TAN_TALL = Math.tan(23 * Math.PI / 180)

/** Camera positions: `wide` shows the whole board, `near` sits at it. p is the position, look the point it looks at. */
export function firstScreen(aspect) {
  if (aspect >= WIDE) return {wide: {p: [1.9, 3.3, 13], look: [0, 3, 0], fov: 30}, near: {p: [1.5, 3.25, 6.2], look: [.3, 2.5, 0], fov: 30}}
  const back = Math.min(14, Math.max(11, 2.6 / (TAN_TALL * aspect)))       // far enough to hold the AGENTS bay
  return {wide: {p: [.6, 3.6, back], look: [0, 3.9, 0], fov: 46}, near: {p: [.9, 3.3, 7.6], look: [.2, 2.7, 0], fov: 46}}
}

/** A camera at a station, for the stage and for the tests. */
export function cameraAt(station, aspect, camera = new PerspectiveCamera(30, 1, .5, 90)) {
  camera.fov = station.fov; camera.aspect = aspect; camera.position.set(...station.p); camera.lookAt(...station.look)
  camera.updateProjectionMatrix(); camera.updateMatrixWorld()
  return camera
}

/**
 * Whether every point is inside the picture. `edge` is the limit as a part of the half width and the half height:
 * 1 is the border of the picture.
 */
export function holds(camera, points, edge = .97) {
  const v = new Vector3()
  return points.every(p => { v.set(p[0], p[1], p[2]).project(camera); return Math.abs(v.x) <= edge && Math.abs(v.y) <= edge && v.z < 1 })
}

// the point of the wall that a place on the screen shows (x and y from -1 to 1)
function onWall(camera, x, y) {
  const far = new Vector3(x, y, .5).unproject(camera), from = camera.position, k = (WALL_Z - from.z) / (far.z - from.z)
  return [from.x + (far.x - from.x) * k, from.y + (far.y - from.y) * k]
}

/**
 * Where a card goes on the screen, for a line at x, y in pixels: beside the line, on the side of the arm that plugged
 * it, and above it. A card that would leave the picture there goes to the other side of its line, so that it does not
 * cover the line's own lamp: the side bays reach the borders of the picture.
 * @returns {[number, number] | null} the card's left and top, or null for a line that is not in the picture
 */
export function cardAt({x, y, side, width, screen: [w, h]}) {
  if (x < 0 || x > w || y < 0 || y > h) return null
  const GAP = 22, EDGE = 10
  let left = side < 0 ? x - width - GAP : x + GAP
  if (left < EDGE) left = x + GAP
  else if (left + width > w - EDGE) left = x - width - GAP
  return [Math.min(w - width - EDGE, Math.max(EDGE, left)), Math.max(EDGE, y - 70)]
}

/**
 * The painted headline: its centre on the wall, its size, and its lines.
 * `ratio` is height / width of the lettering, which the view measures from the font.
 */
export function headline(aspect, ratio = aspect >= WIDE ? .285 : .9) {
  const camera = cameraAt(firstScreen(aspect).wide, aspect), wide = aspect >= WIDE
  const bottom = wide ? 4.43 : 4.75                                          // just above the top of the board
  const [left] = onWall(camera, -1, .45), [right] = onWall(camera, 1, .45), [, top] = onWall(camera, 0, 1), span = right - left
  let width = wide ? Math.min(10.4, span * .7) : Math.min(7, span * .84)
  width = Math.min(width, (top - .15 - bottom) / ratio)                      // and it stays under the top of the window
  // wide: it starts near the left edge, as in a poster, but never moves further from the robot than in a 16 by 10 window
  const x = wide ? Math.max(left + span * .078 + width / 2, -2.25) : (left + right) / 2
  return {p: [x, bottom + width * ratio / 2, WALL_Z + .012], width, height: width * ratio, lines: wide ? ['Every agent', 'on its own line.'] : ['Every', 'agent on', 'its own', 'line.']}
}
