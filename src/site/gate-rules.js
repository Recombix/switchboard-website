// The decisions of the gate, with no code that runs on import, so that they can be tested without a browser.

/**
 * Can this browser run the live scene?
 * `live`: start it now. `play`: show the stills and offer a Play button (the visitor asked for reduced motion).
 */
export function canRunLive({webgl2, finePointer, hover, width, reducedMotion, saveData}) {
  const able = Boolean(webgl2 && finePointer && hover && width >= 900 && !saveData)
  return {live: able && !reducedMotion, play: able && Boolean(reducedMotion)}
}

/**
 * Is the device too slow for the live scene?
 * @param {number[]} frameTimes seconds per frame at the lowest quality, most recent last
 */
export function isSlow(frameTimes) {
  const total = frameTimes.reduce((a, x) => a + x, 0)
  return total >= 2 - 1e-9 && frameTimes.length / total < 30
}
