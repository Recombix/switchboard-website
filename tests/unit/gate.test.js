import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest'
import {canRunLive, createJudge, isSlow, soon, why, within} from '../../src/site/gate-rules.js'

const able = {webgl2: true, finePointer: true, hover: true, width: 1440, reducedMotion: false, saveData: false}

it('runs the live scene when every condition holds', () => expect(canRunLive(able)).toEqual({live: true, play: false}))
for (const [name, change] of [
  ['no WebGL 2', {webgl2: false}], ['a touch screen with no mouse', {finePointer: false}], ['no hover', {hover: false}],
  ['a window under 900 pixels', {width: 899}], ['a request for less data', {saveData: true}],
]) it(`shows the stills with ${name}, and offers no Play button`, () => expect(canRunLive({...able, ...change})).toEqual({live: false, play: false}))
it('runs the live scene at exactly 900 pixels', () => expect(canRunLive({...able, width: 900}).live).toBe(true))
it('shows the stills with reduced motion, and offers Play', () => expect(canRunLive({...able, reducedMotion: true})).toEqual({live: false, play: true}))
it('offers no Play with reduced motion on a device that cannot run the scene', () => expect(canRunLive({...able, reducedMotion: true, webgl2: false})).toEqual({live: false, play: false}))

const frames = (seconds, fps) => Array(Math.round(seconds * fps)).fill(1 / fps)
it('is slow at 27 frames per second for two seconds', () => expect(isSlow(frames(2, 27))).toBe(true))
it('is not slow at 31 frames per second', () => expect(isSlow(frames(2, 31))).toBe(false))
it('does not judge less than two seconds', () => expect(isSlow(frames(1, 10))).toBe(false))
it('is not slow when a browser that holds itself to 30 frames per second has a late frame', () => expect(isSlow([...frames(1.9, 30), 2 / 30])).toBe(false))

// ---------- the judge ----------
/** Runs a judge for a number of seconds. `cost(quality)` is the seconds that a frame takes at that quality. Returns what the judge said, in order. */
function watch(judge, seconds, cost) {
  const said = []
  for (let t = 0; t < seconds;) { const dt = cost(judge.quality, t); t += dt; const verdict = judge.frame(dt); if (verdict) said.push(verdict) }
  return said
}
// a screen draws 60 frames per second at most, and a frame that is not ready waits for the next one
const onScreen = seconds => Math.max(1, Math.ceil(seconds * 60 - 1e-6)) / 60

it('says nothing to a device that draws 60 frames per second', () => {
  expect(watch(createJudge(), 20, () => 1 / 60)).toEqual([])
})
it('takes one quality step from a device that it helps, and stays there', () => {
  const judge = createJudge()
  expect(watch(judge, 20, quality => onScreen(quality === 0 ? .02 : .012))).toEqual([{quality: 1}])
  expect(judge.quality).toBe(1)
})
it('goes to the lowest step when the middle one is not enough, and stays live when the lowest is', () => {
  expect(watch(createJudge(), 20, quality => onScreen([.025, .018, .012][quality]))).toEqual([{quality: 1}, {quality: 2}])
})
it('sends a device back to the stills when it is under 30 frames per second at the lowest step', () => {
  expect(watch(createJudge(), 9, quality => [.08, .06, .045][quality])).toEqual([{quality: 1}, {quality: 2}, 'slow'])   // the page takes the scene away at the first 'slow'
})
it('gives the first quality back to a browser that holds itself to 30 frames per second, and keeps it live', () => {
  const judge = createJudge()
  // one frame in 40 is late, as on a laptop that does other work
  let n = 0
  expect(watch(judge, 60, () => ++n % 40 ? 1 / 30 : 2 / 30)).toEqual([{quality: 1}, {quality: 2}, {quality: 0}])
  expect(judge.quality).toBe(0)
})
it('still sends a browser that holds its rate back to the stills when it falls well under 30', () => {
  const judge = createJudge()
  expect(watch(judge, 20, () => 1 / 30)).toEqual([{quality: 1}, {quality: 2}, {quality: 0}])
  expect(watch(judge, 10, () => 1 / 20)[0]).toBe('slow')
})
it('does not count the frames that build the picture again after a change of quality', () => {
  // A browser that holds itself to 30 frames per second, on a screen with two steps. The second frame after each change
  // takes a quarter of a second: the shaders are made again for it. Counted, it reads as 27 frames per second, a slow device.
  const judge = createJudge({steps: [0, 2]})
  let last = judge.quality, since = 99
  const said = watch(judge, 30, quality => { if (quality !== last) { last = quality; since = 0 } return ++since === 2 ? .25 : 1 / 30 })
  expect(said).toEqual([{quality: 2}, {quality: 0}])
  expect(judge.quality).toBe(0)
})
it('skips the middle step on a screen where it changes nothing', () => {
  expect(watch(createJudge({steps: [0, 2]}), 20, quality => onScreen(quality === 0 ? .02 : .012))).toEqual([{quality: 2}])
})
it('does not count one long frame', () => {
  let n = 0
  expect(watch(createJudge(), 20, () => ++n === 300 ? .9 : 1 / 60)).toEqual([])
})
it('is slow at once after three long frames in a row, which the count of frames per second never sees', () => {
  expect(watch(createJudge(), 2.5, () => .7)).toEqual(['slow'])
})
it('does not judge the first frames after a start or a pause', () => {
  const judge = createJudge()
  expect(watch(judge, 3.2, () => 1 / 20)).toEqual([])            // 1.5 seconds to warm up, and no whole window of 2 seconds yet
  judge.rest()
  expect(watch(judge, 3.2, () => 1 / 20)).toEqual([])
  expect(watch(judge, .5, () => 1 / 20)).toEqual([{quality: 1}])
})

// ---------- a wait that the signal can end ----------
it('gives the promise\'s value when the signal stays quiet', async () => {
  expect(await within(Promise.resolve(7), new AbortController().signal)).toBe(7)
  expect(await within(Promise.resolve(7))).toBe(7)
})
it('fails with the signal\'s reason when the promise never ends', async () => {
  const stop = new AbortController(), wait = within(new Promise(() => {}), stop.signal)
  stop.abort(new Error('too long'))
  await expect(wait).rejects.toThrow('too long')
  await expect(within(new Promise(() => {}), stop.signal)).rejects.toThrow('too long')
})

// ---------- a wait with a time limit that never fails ----------
it('gives the value of a wait that ends in time', async () => {
  expect(await soon(Promise.resolve(7), 50)).toBe(7)
  expect(await soon(7, 50), 'a plain value is a wait that has ended').toBe(7)
})
describe('with a clock that the test moves', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })
  it('gives nothing for a wait that takes longer than the limit, at the limit', async () => {
    let ended = false
    const wait = soon(new Promise(() => {}), 3000).then(value => { ended = true; return value })    // WebKit's wait for a font that failed never ends
    await vi.advanceTimersByTimeAsync(2999)
    expect(ended, 'not before the limit').toBe(false)
    await vi.advanceTimersByTimeAsync(1)
    expect(ended, 'at the limit').toBe(true)
    expect(await wait).toBeUndefined()
  })
  it('gives nothing for a wait that fails, and does not wait for the limit', async () => {
    expect(await soon(Promise.reject(new Error('no')), 5000)).toBeUndefined()      // no time has passed on the test's clock
    expect(vi.getTimerCount(), 'and it leaves no timer').toBe(0)
  })
})

// ---------- why a start failed ----------
it('says the reason of the stop when the failure is the stop itself', () => {
  const stop = new AbortController(), reason = new Error('it took too long to load'); stop.abort(reason)
  expect(why(reason, stop.signal), 'our own wait ends with the reason').toBe(reason)
  const browsers = Object.assign(new Error('Fetch is aborted'), {name: 'AbortError'})
  expect(why(browsers, stop.signal), "a download that was stopped fails with the browser's words").toBe(reason)
})
it('says the failure itself when the start was not stopped, or when something else failed after the stop', () => {
  const fault = new Error('models: the robot has no part Head')
  expect(why(fault, new AbortController().signal)).toBe(fault)
  const stop = new AbortController(); stop.abort(new Error('it took too long to load'))
  expect(why(fault, stop.signal), 'a fault that shows after the stop is still the fault').toBe(fault)
  expect(why(Object.assign(new Error('The user aborted a request.'), {name: 'AbortError'}), new AbortController().signal).message, 'a stop that is not ours').toBe('The user aborted a request.')
})
