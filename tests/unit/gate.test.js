import {expect, it} from 'vitest'
import {canRunLive, isSlow} from '../../src/site/gate-rules.js'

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
it('is slow under 30 frames per second for two seconds', () => expect(isSlow(frames(2, 29))).toBe(true))
it('is not slow at 31 frames per second', () => expect(isSlow(frames(2, 31))).toBe(false))
it('does not judge less than two seconds', () => expect(isSlow(frames(1, 10))).toBe(false))
