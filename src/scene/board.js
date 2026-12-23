// The state of the switchboard: which cord is in which line, and what each lamp shows.
// It has no drawing code, so that the rules can be tested without a browser.

const LAMPS = ['off', 'lit', 'flash', 'green']

/**
 * @param {{sockets: {id: string, bay: string, row: number, col: number, p: number[], q: number[]}[],
 *          cords: {id: string, bay: string, side: number, base: number[], colour: string}[]}} layout
 */
export function createBoard(layout) {
  const lines = new Map(layout.sockets.map(s => [s.id, {...s, cord: null, reservedBy: null, lamp: 'off'}]))
  const cords = new Map(layout.cords.map(c => [c.id, {...c, line: null}]))
  const listeners = []
  const tell = event => { for (const fn of listeners) fn(event) }

  const lineOf = id => { const l = lines.get(id); if (!l) throw new Error(`unknown line: ${id}`); return l }
  const cordOf = id => { const c = cords.get(id); if (!c) throw new Error(`unknown cord: ${id}`); return c }

  function unplug(cordId) {
    const cord = cordOf(cordId)
    if (!cord.line) return
    const line = lineOf(cord.line)
    line.cord = null; line.lamp = 'off'; cord.line = null
    tell({type: 'unplug', cord: cordId, line: line.id})
  }

  /** Puts a cord in a line and lights its lamp. The cord leaves the line it was in. */
  function plug(cordId, lineId) {
    const cord = cordOf(cordId), line = lineOf(lineId)
    if ((line.cord && line.cord !== cordId) || (line.reservedBy && line.reservedBy !== cordId)) throw new Error(`line taken: ${lineId}`)
    if (cord.line === lineId) return
    unplug(cordId)
    line.cord = cordId; line.reservedBy = null; line.lamp = 'lit'; cord.line = lineId
    tell({type: 'plug', cord: cordId, line: lineId})
  }

  function lamp(lineId, state) {
    if (!LAMPS.includes(state)) throw new Error(`unknown lamp state: ${state}`)
    const line = lineOf(lineId)
    if (line.lamp === state) return
    line.lamp = state
    tell({type: 'lamp', cord: line.cord, line: lineId})
  }

  /** Keeps a line for a cord that is on its way there, so that no other job chooses it. */
  function reserve(lineId, cordId) {
    const line = lineOf(lineId)
    if (line.cord || (line.reservedBy && line.reservedBy !== cordId)) throw new Error(`line taken: ${lineId}`)
    line.reservedBy = cordOf(cordId).id
  }
  function release(lineId) { lineOf(lineId).reservedBy = null }

  /** The ids of the lines of one bay that hold no cord and are not reserved. */
  const free = bay => [...lines.values()].filter(l => l.bay === bay && !l.cord && !l.reservedBy).map(l => l.id)

  return {lines, cords, plug, unplug, lamp, reserve, release, free, on: fn => { listeners.push(fn) }}
}
