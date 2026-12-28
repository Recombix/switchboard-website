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
 * A promise that also fails when the signal does. Not every wait can be stopped from outside, and a start that
 * was given up must not go on.
 * @param {Promise} promise
 * @param {AbortSignal} [signal]
 */
export function within(promise, signal) {
  if (!signal) return promise
  return Promise.race([promise, new Promise((_, fail) => {
    if (signal.aborted) fail(signal.reason); else signal.addEventListener('abort', () => fail(signal.reason), {once: true})
  })])
}

/**
 * A wait with a time limit that never fails: for something that the scene can start without.
 * @param {Promise<T> | T} promise
 * @param {number} ms the limit, in milliseconds
 * @returns {Promise<T | undefined>} the promise's value; undefined when it fails or takes longer than the limit
 * @template T
 */
export function soon(promise, ms) {
  let timer
  const limit = new Promise(done => { timer = setTimeout(done, ms) })
  return Promise.race([Promise.resolve(promise).catch(() => {}), limit]).finally(() => clearTimeout(timer))
}

/**
 * Why a start failed. A download that the signal stopped fails with the browser's own words, so the signal's reason is
 * given for it. Any other failure is given as it is, also when it shows after the stop.
 * @param {unknown} error what the start failed with
 * @param {AbortSignal} signal the signal that can stop the start
 */
export function why(error, signal) {
  const stopped = signal.aborted && (error === signal.reason || error?.name === 'AbortError')
  return stopped ? signal.reason : error
}

const WINDOW = 2            // seconds of frames that a decision is made from
const WARM_UP = 1.5         // the first frames after a start fill the graphics card, and say nothing about the device
const STEP_DOWN_FPS = 45    // under this rate the picture loses one quality step
const SLOW_FPS = 30         // under this rate at the lowest quality the device is slow
const LATE = 2              // a browser that holds itself to 30 frames a second reads a little under 30 when a frame is late
const GAIN = 1.15           // a lower quality must make the scene this much faster, or it has bought nothing
const LONG = .5             // a frame that takes longer than this is a hitch: one is not counted, three in a row are
const SETTLE = 3            // the frames after a change of quality make the shaders and the picture's buffers again

/**
 * Is the device too slow for the live scene?
 * @param {number[]} frameTimes seconds per frame at the lowest quality, most recent last
 */
export function isSlow(frameTimes) {
  const total = frameTimes.reduce((a, x) => a + x, 0)
  return total >= WINDOW - 1e-9 && frameTimes.length / total < SLOW_FPS - LATE
}

/**
 * Watches the frame times of the live scene and says what to do about them.
 *
 * - Two seconds under 45 frames a second cost one quality step, until the lowest step.
 * - At the lowest step, under 30 frames a second: the device is slow.
 * - At the lowest step, not slow, but no faster than at the first step: the browser holds the rate itself (a laptop
 *   on low power draws 30 frames a second whatever the picture costs). A worse picture buys nothing there, so the
 *   first quality comes back and stays.
 * - Three frames in a row that each take over half a second: the device is slow, at once.
 * - The first three frames after a change of quality are not counted: they build the picture again, and one of them
 *   takes long on any device. Counted, it made a browser that holds 30 frames a second read as slow.
 *
 * @param {{steps?: number[]}} [options] the quality steps that change something on this screen, best first
 */
export function createJudge({steps = [0, 1, 2]} = {}) {
  let times = [], total = 0, warm = 0, at = 0, first = null, held = false, long = 0, settle = 0
  const clear = () => { times = []; total = 0 }
  const to = index => { at = index; clear(); settle = SETTLE; return {quality: steps[at]} }
  return {
    get quality() { return steps[at] },
    /** Forgets the frames so far: the loop has started again after a pause. */
    rest() { clear(); warm = 0; long = 0; settle = 0 },
    /**
     * @param {number} dt the seconds that the last frame took
     * @returns {undefined | 'slow' | {quality: number}} what to do: nothing, go back to the stills, or draw at this quality
     */
    frame(dt) {
      if (settle > 0) { settle--; return undefined }
      if (dt > LONG) { if (++long < 3) return undefined; long = 0; clear(); return 'slow' }
      long = 0
      if ((warm += dt) < WARM_UP) return undefined
      times.push(dt); total += dt
      while (times.length > 1 && total - times[0] >= WINDOW) total -= times.shift()
      if (total < WINDOW - 1e-9) return undefined
      const rate = times.length / total
      if (held) { if (isSlow(times)) { clear(); return 'slow' } return undefined }
      if (rate >= STEP_DOWN_FPS) { first = null; return undefined }
      if (at < steps.length - 1) { first ??= rate; return to(at + 1) }
      if (isSlow(times)) { clear(); return 'slow' }
      if (first !== null) {                                  // the first whole window at the lowest step: did the steps help?
        const helped = rate >= first * GAIN
        first = null
        if (!helped) { held = true; return to(0) }
      }
      return undefined
    },
  }
}
