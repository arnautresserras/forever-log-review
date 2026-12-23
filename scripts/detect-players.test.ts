// Which players a log offers, and the spec each is reviewed as (plan 013 D11).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { detectPlayers } from '../src/core/build.ts'
import { createParser, type Facts } from '../src/core/parse.ts'
import { loadEnhancementSpec, loadSpec } from './rules.ts'

const specs = [loadSpec(), loadEnhancementSpec()]
const TALENTS = /^(.*COMBATANT_INFO,(Player-1-0000000[AF]),[^[\n]*)\[.*\]/gm

// The log with the reviewed player's talents in each pull replaced; '' leaves the pull without talents.
function facts(path: string, talents?: string[]): Facts {
  let n = 0
  const text = readFileSync(`test-logs/${path}.txt`, 'utf8')
  const parser = createParser()
  parser.push(talents ? text.replace(TALENTS, (_line, head: string) => `${head}[${talents[n++]}]`) : text)
  return parser.finish()
}
const players = (f: Facts) => detectPlayers(f, specs).map((p) => [p.name, p.spec])

const RESTORATION = '(104724,1,5)'
const ENHANCEMENT = '(104740,1,5)'
const COMBAT = '(105757,1,5)'
const SHAMAN = [['Testshaman-Realm-EU', 'enhancement']]
const ROGUE = [['Testrogue-Realm-EU', 'deep-sub']]

describe('players by the build they raided in', () => {
  it('lists a Subtlety rogue and an Enhancement shaman, each with its spec', () => {
    expect(players(facts('night-a'))).toEqual(ROGUE)
    expect(players(facts('enhancement/sim-enhancement'))).toEqual(SHAMAN)
  })

  it('lists a shaman with one Enhancement and one Restoration pull, in either order', () => {
    expect(players(facts('enhancement/other-build'))).toEqual(SHAMAN)
    expect(players(facts('enhancement/other-build', [RESTORATION, ENHANCEMENT]))).toEqual(SHAMAN)
  })

  it('leaves out a shaman with only Restoration pulls and a Combat rogue, whatever they cast', () => {
    const restoration = facts('enhancement/other-build', [RESTORATION, RESTORATION])
    expect(restoration.events.some((e) => e.spell === 'Stormstrike')).toBe(true)
    expect(players(restoration)).toEqual([])
    const combat = facts('night-a', [COMBAT, COMBAT, COMBAT])
    expect(combat.events.some((e) => e.spell === 'Death Mark')).toBe(true)
    expect(players(combat)).toEqual([])
    // Talents in one pull are enough to tell.
    expect(players(facts('enhancement/other-build', ['', RESTORATION]))).toEqual([])
  })

  it('with no talents in the log, goes by the spells cast', () => {
    expect(players(facts('enhancement/other-build', ['', '']))).toEqual(SHAMAN)
    expect(players(facts('night-a', ['', '', '']))).toEqual(ROGUE)
  })
})
