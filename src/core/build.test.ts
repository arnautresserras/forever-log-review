import { describe, expect, it } from 'vitest'
import { buildOf, pullBuilds } from './build.ts'
import { createParser } from './parse.ts'

const talents = (...pairs: [node: number, rank: number][]) => pairs.map(([node, rank]) => ({ node, rank }))
const SHAMAN = 'Player-1-0000AAAA'

// The builds of one raid pull per roster tail (what follows the stats on the player's COMBATANT_INFO line).
function builds(...tails: string[]) {
  const parser = createParser()
  tails.forEach((tail, i) => {
    const at = `12/14/2026 21:0${i}`
    parser.push([
      `${at}:00.0000  ENCOUNTER_START,3491,"Chillhowl",243,10,3052`,
      `${at}:00.0000  COMBATANT_INFO,Player-1-0000BBBB,0,1,2,[(105740,1,5)]`,
      `${at}:00.0000  COMBATANT_INFO,${SHAMAN},0,1,2${tail}`,
      `${at}:30.0000  ENCOUNTER_END,3491,"Chillhowl",243,10,1,30000`,
    ].join('\n') + '\n')
  })
  return pullBuilds(parser.finish(), SHAMAN, 6)
}

describe('buildOf', () => {
  it.each([
    ['Enhancement', talents([104724, 5], [104740, 5], [104756, 5], [104772, 3]), { class: 'Shaman', tree: 'Enhancement' }],
    ['Restoration', talents([104724, 5], [104739, 5], [104740, 5]), { class: 'Shaman', tree: 'Restoration' }],
    ['Beast Mastery', talents([104960, 5], [104976, 5], [104981, 5]), { class: 'Hunter', tree: 'Beast Mastery' }],
    ['Subtlety', talents([105736, 5], [105737, 5], [105756, 3], [105757, 5]), { class: 'Rogue', tree: 'Subtlety' }],
  ])('names %s', (_, list, build) => {
    expect(buildOf(list)).toEqual(build)
  })

  it('counts points, not talents', () => {
    expect(buildOf(talents([104757, 1], [104758, 1], [104740, 3]))?.tree).toBe('Enhancement')
  })

  it('gives a tie to the first tree in the file', () => {
    expect(buildOf(talents([104724, 5], [104740, 5]))?.tree).toBe('Enhancement')
  })

  it('ignores a node in no range', () => {
    expect(buildOf(talents([110866, 5], [104740, 1]))?.tree).toBe('Enhancement')
    expect(buildOf(talents([110866, 5]))).toBeNull()
  })

  it('has no build for a mage, whose nodes start right after Combat', () => {
    expect(buildOf(talents([105778, 3], [105781, 1]))).toBeNull()
  })
})

describe('pullBuilds', () => {
  it('reads the player\'s own talents in each pull', () => {
    expect(builds(',[(104740,1,5),(104724,1,2)],(0,0)', ',[(104740,1,1),(104724,1,2)],(0,0)').map((b) => b?.tree))
      .toEqual(['Enhancement', 'Restoration'])
  })

  it('has no build for an empty talent list, whatever the later groups hold', () => {
    expect(builds(',[],(0,0,0,0),[(104740,63,5)]')).toEqual([null])
  })

  it('has no build for a roster line without a talent group', () => {
    expect(builds('')).toEqual([null])
  })
})
