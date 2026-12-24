// The stills of the first screen: one picture of the live scene for each range of window shapes.
//
// A still is the scene as a window of the still's own shape shows it. The page lays it over the whole first screen
// (object-fit: cover, held at the top), so a window of another shape cuts it: at the sides when the window is
// narrower than the still, at the bottom when it is wider. The headline is painted in the picture, so one still for
// all tall windows and one for all wide ones cut the headline off in most of them. Each still here serves the
// windows up to its own shape, where only the sides go, and the headline of that shape still has room.
//
// The page's markup names the same files with the same limits, and a unit test holds the two together.
// This file is for the scripts and the tests. The page does not load it.

/**
 * `below`: the still serves windows whose shape (width / height) is under this number, and not under the one before.
 * Each still has the shape of the widest window that it serves, but for the first and the last:
 * the first is a little narrower, so that the tallest phones lose little of the bay at the sides, and
 * the last serves every wider window, which cuts its floor.
 */
export const STILLS = [
  {file: 'first-phone.webp', width: 1260, height: 2520, below: .572},
  {file: 'first-tall.webp', width: 1600, height: 2000, below: .8},
  {file: 'first-square.webp', width: 2380, height: 2000, below: 1.2},
  {file: 'first-landscape.webp', width: 2484, height: 1800, below: 1.42},
  {file: 'first-wide.webp', width: 3840, height: 1600, below: Infinity},
]

/** The picture that link previews show. It is not on the page. */
export const PREVIEW = {file: 'og.jpg', width: 1200, height: 630}

/** The still that a window of this shape gets. */
export const stillFor = aspect => STILLS.find(still => aspect < still.below)

/**
 * Where a point of a still is in a window that shows it, both from 0 to 1 with y from the top.
 * @param {{width: number, height: number}} still
 * @param {number} aspect the window's width / height
 * @param {[number, number]} point
 */
export function inWindow(still, aspect, [x, y]) {
  const own = still.width / still.height
  return aspect <= own ? [(x - (1 - aspect / own) / 2) / (aspect / own), y] : [x, y / (own / aspect)]
}
