// The page's entry script. It decides between the still and the live scene, and swaps them.
import {canRunLive} from './gate-rules.js'

const LIMIT = 10000                 // milliseconds that the live scene has to load; after that the still stays
const FROZEN = new URLSearchParams(location.search).has('still')      // the stills script asks for the still's own frame, on any window
const $ = id => document.getElementById(id)
const canvas = $('scene'), play = $('play'), pause = $('pause'), seat = $('seat'), lines = $('lines')
let live = null, starting = false, offerPlay = false, lost = false

function environment() {
  const mq = query => matchMedia(query).matches
  let webgl2 = false
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    webgl2 = Boolean(gl); gl?.getExtension('WEBGL_lose_context')?.loseContext()
  } catch { /* no 3D */ }
  return {
    webgl2, finePointer: mq('(pointer: fine)'), hover: mq('(hover: hover)'), width: innerWidth,
    reducedMotion: mq('(prefers-reduced-motion: reduce)'), saveData: Boolean(navigator.connection?.saveData) || mq('(prefers-reduced-data: reduce)'),
  }
}

/** state: 'still', 'live', 'paused' (the scene's last frame stays on the screen), or 'frozen' (the still's frame, for the stills script). */
function show(state) {
  canvas.classList.toggle('on', state !== 'still')
  pause.hidden = seat.hidden = lines.hidden = state !== 'live'
  play.hidden = !(state === 'paused' || (state === 'still' && offerPlay))
}

function toStill() {
  live?.dispose(); live = null
  canvas.hidden = true; show('still')
}

async function goLive() {
  if (live || starting) return
  starting = true
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(new Error('it took too long to load')), LIMIT)
  canvas.hidden = false                                  // the scene needs the canvas's size; the still shows through until the first frame is ready
  try {
    const {startLive} = await import('../scene/main.js')
    stop.signal.throwIfAborted()
    const ui = {seat, cards: [...document.querySelectorAll('.card')], list: lines, said: $('said')}
    live = await startLive(canvas, ui, {signal: stop.signal, frozen: FROZEN, onSlow: () => { offerPlay = false; toStill() }})
    show(FROZEN ? 'frozen' : 'live')
  } catch (error) {
    console.warn(`The live scene did not start: ${error?.message ?? error}`)
    toStill()
  } finally { clearTimeout(timer); starting = false }
}

function startGate() {
  const {live: now, play: later} = canRunLive(environment())
  offerPlay = later
  pause.addEventListener('click', () => { live?.pause(); show('paused') })
  play.addEventListener('click', () => { if (live) { live.resume(); show('live') } else goLive() })
  // the browser can take the 3D context away, and give it back later
  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); if (live) { lost = true; toStill() } })
  canvas.addEventListener('webglcontextrestored', () => { if (lost) { lost = false; goLive() } })
  show('still')
  if (now || FROZEN) goLive()
}

startGate()
