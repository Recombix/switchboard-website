import {expect, it} from 'vitest'
import {createBoard} from '../../src/scene/board.js'
import {layout} from './fixture.js'

it('has 125 lines, 55 of them on AGENTS', () => {
  const b = createBoard(layout())
  expect(b.lines.size).toBe(125)
  expect(b.free('AGENTS')).toHaveLength(55)
})
it('plugs a cord, lights the lamp and takes the line', () => {
  const b = createBoard(layout())
  b.plug('c1', 'AGENTS-03')
  expect(b.lines.get('AGENTS-03')).toMatchObject({cord: 'c1', lamp: 'lit'})
  expect(b.free('AGENTS')).not.toContain('AGENTS-03')
})
it('moving a cord frees the old line and puts its lamp out', () => {
  const b = createBoard(layout())
  b.plug('c1', 'AGENTS-03'); b.plug('c1', 'AGENTS-07')
  expect(b.lines.get('AGENTS-03')).toMatchObject({cord: null, lamp: 'off'})
  expect(b.cords.get('c1').line).toBe('AGENTS-07')
})
it('refuses a taken line', () => {
  const b = createBoard(layout())
  b.plug('c1', 'AGENTS-03')
  expect(() => b.plug('c2', 'AGENTS-03')).toThrow(/taken/)
})
it('refuses a line reserved for another cord, and takes it for the cord it is reserved for', () => {
  const b = createBoard(layout())
  b.reserve('AGENTS-09', 'c2')
  expect(() => b.plug('c1', 'AGENTS-09')).toThrow(/taken/)
  b.plug('c2', 'AGENTS-09')
  expect(b.lines.get('AGENTS-09')).toMatchObject({cord: 'c2', reservedBy: null})
})
it('a reserved line is not free, and release frees it', () => {
  const b = createBoard(layout())
  b.reserve('AGENTS-09', 'c2')
  expect(b.free('AGENTS')).not.toContain('AGENTS-09')
  b.release('AGENTS-09')
  expect(b.free('AGENTS')).toContain('AGENTS-09')
})
it('tells listeners what changed', () => {
  const b = createBoard(layout()), seen = []
  b.on(e => seen.push(e.type))
  b.plug('c1', 'AGENTS-03'); b.unplug('c1')
  expect(seen).toEqual(['plug', 'unplug'])
})
it('refuses an unknown cord, line or lamp state', () => {
  const b = createBoard(layout())
  expect(() => b.plug('nope', 'AGENTS-03')).toThrow(/unknown cord/)
  expect(() => b.plug('c1', 'AGENTS-99')).toThrow(/unknown line/)
  expect(() => b.lamp('AGENTS-03', 'purple')).toThrow(/unknown lamp state/)
})
