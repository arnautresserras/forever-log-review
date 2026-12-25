import { describe, expect, it } from 'vitest'
import { itemLevel } from './gear.ts'
import { createParser } from './parse.ts'

// The cases of oracle/test_shared.py.
const ME = 'Player-1-0000AAAA'
const slot = (item: number, level: number, enchant = '') => `(${item},${level},(${enchant}),(),())`

// The item level read from my roster line, which ends in `tail`; another player's gear comes first.
function levelOf(tail: string) {
  const parser = createParser()
  parser.push([
    `12/14/2026 21:00:00.0000  COMBATANT_INFO,Player-1-0000BBBB,0,1,2,[(105740,1,5)],(0,0,0,0),[${slot(9, 10)}],[]`,
    `12/14/2026 21:00:00.0000  COMBATANT_INFO,${ME},0,1,2${tail}`,
  ].join('\n'))
  return itemLevel(parser.finish().events, ME)
}
const worn = (...slots: string[]) => levelOf(`,[(105740,1,5)],(0,0,0,0),[${slots.join(',')}],[Creature-0-1,16609,1]`)

describe('itemLevel', () => {
  it('leaves out the shirt, the tabard and empty slots', () => {
    const slots = Array.from({ length: 19 }, () => slot(0, 0))
    slots[0] = slot(1, 60)
    slots[3] = slot(2, 1)
    slots[15] = slot(3, 71)
    slots[18] = slot(4, 1)
    expect(worn(...slots)).toBe(65.5)
  })

  it('reads an enchanted item as one slot, and rounds to 0.1', () => {
    expect(worn(slot(1, 60, '803,1643,0'), slot(2, 61), slot(3, 61))).toBe(60.7)
  })

  it('reads the gear of a player with no talents', () => {
    expect(levelOf(`,[],(0,0,0,0),[${slot(1, 60)}],[]`)).toBe(60)
  })

  it('is null without a gear group, or with nothing worn', () => {
    expect([levelOf(''), levelOf(',[(105740,1,5)]'), worn(), worn(slot(0, 0))]).toEqual([null, null, null, null])
  })
})
