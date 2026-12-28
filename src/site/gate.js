// The page's entry script. It decides between the still and the live scene, and swaps them.
import {canRunLive, within} from './gate-rules.js'

const LIMIT = 10000                 // milliseconds that the live scene has to load; after that the still stays
const FROZEN = new URLSearchParams(location.search).has('still')      // the stills script asks for the still's own frame, on any window
const $ = id => document.getElementById(id)
const canvas = $('scene'), play = $('play'), pause = $('pause'), seat = $('seat'), lines = $('lines')
let live = null                     // the scene, when it is on the page
let attempt = null                  // the AbortController of a start that is under way
let state = 'still', offerPlay = false, lost = false, pausedWhenLost = false

function environment() {
  const mq = query => matchMedia(query).matches
  let webgl2 = false
  try {
    // The test context is left for the browser to free. Thrown away by hand, it makes Firefox print a warning on every visit.
    webgl2 = Boolean(document.createElement('canvas').getContext('webgl2'))
  } catch { /* no 3D */ }
  return {
    webgl2, finePointer: mq('(pointer: fine)'), hover: mq('(hover: hover)'), width: innerWidth,
    reducedMotion: mq('(prefers-reduced-motion: reduce)'), saveData: Boolean(navigator.connection?.saveData) || mq('(prefers-reduced-data: reduce)'),
  }
}

/** state: 'still', 'live', 'paused' (the scene's last frame stays on the screen), or 'frozen' (the still's frame, for the stills script). */
function show(next) {
  const focused = document.activeElement
  state = next
  canvas.classList.toggle('on', state !== 'still')
  pause.hidden = seat.hidden = lines.hidden = state !== 'live'
  play.hidden = !(state === 'paused' || (state === 'still' && offerPlay))
  // Play and Pause take each other's place. When the control that had the focus has gone, the one that is there now gets it,
  // so that the keyboard keeps its place on the page.
  if (focused?.closest?.('[hidden]')) [pause, play].find(button => !button.hidden)?.focus()
}

function toStill() {
  live?.dispose(); live = null
  canvas.hidden = true; show('still')
}

async function goLive() {
  if (live || attempt) return
  const mine = attempt = new AbortController(), timer = setTimeout(() => mine.abort(new Error('it took too long to load')), LIMIT)
  canvas.hidden = false                                  // the scene needs the canvas's size; the still shows through until the first frame is ready
  performance.mark('exchange:go')
  try {
    const {startLive} = await within(import('../scene/main.js'), mine.signal)
    const ui = {seat, cards: [...document.querySelectorAll('.card')], list: lines, said: $('said')}
    live = await startLive(canvas, ui, {signal: mine.signal, frozen: FROZEN, onSlow: () => { offerPlay = false; toStill() }})
    if (pausedWhenLost) { live.pause(); show('paused') } else show(FROZEN ? 'frozen' : 'live')
  } catch (error) {
    // a download that the signal stopped fails with the browser's own words in WebKit, so the signal's reason is asked first
    const why = mine.signal.aborted ? mine.signal.reason : error
    console.warn(`The live scene did not start: ${why?.message ?? why}`)
    toStill()
  } finally { clearTimeout(timer); attempt = null; pausedWhenLost = false }
}

/** Runs a function when the still is on the screen, or cannot be: the still comes first, and the scene loads after it. */
function afterStill(run) {
  const picture = document.querySelector('#still img')
  if (!picture || picture.complete) { run(); return }
  picture.addEventListener('load', run, {once: true}); picture.addEventListener('error', run, {once: true})
}

function startGate() {
  const {live: now, play: later} = canRunLive(environment())
  offerPlay = later
  pause.addEventListener('click', () => { live?.pause(); show('paused') })
  play.addEventListener('click', () => { if (live) { live.resume(); show('live') } else goLive() })
  // The browser can take the 3D context away, and give it back later. The scene comes back as the visitor left it.
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    if (!live && !attempt) return
    lost = true; pausedWhenLost = state === 'paused'
    attempt?.abort(new Error('the browser took the 3D context away'))
    toStill()
  })
  canvas.addEventListener('webglcontextrestored', () => { if (lost) { lost = false; goLive() } })
  show('still')
  if (now || FROZEN) afterStill(goLive)
}

startGate()
