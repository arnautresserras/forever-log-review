import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { detectPlayers } from '../src/core/build.ts'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { selectPulls } from '../src/core/pull.ts'
import { unclassifiedAbilities } from '../src/core/unclassified.ts'
import { buildReport } from '../src/specs/deep-sub/report.ts'
import { buildTimelines } from '../src/specs/deep-sub/timeline.ts'
import { abilityLookup } from '../src/core/rules.ts'
import { loadRules, loadSpec } from './rules.ts'

// test-logs/merged.txt holds two dungeon pulls, four raid pulls on one night and one on the next
// (plan 009 T01). Only the raid pulls with the player, 3 and 6 of the file, are reviewed.
const rules = loadRules()
const parser = createParser()
parser.push(readFileSync('test-logs/merged.txt', 'utf8'))
const facts = parser.finish()
const guid = findPlayer(facts, 'Testrogue-Realm-EU')
const min = rules.spec.pulls.min_raid_size

describe('merged log', () => {
  it('selects the raid pulls with the player and gives every other pull a reason', () => {
    const { pulls, left_out } = selectPulls(facts, guid, min)
    expect(pulls.map((e) => e.index)).toEqual([3, 6])
    expect(left_out.map((l) => [l.index, l.encounter, l.reason])).toEqual([
      [1, 'Testgatekeeper', 'not-raid'],
      [2, 'Testgatekeeper', 'not-raid'],
      [4, 'Chillhowl', 'no-roster'],
      [5, 'Chillhowl', 'not-in-roster'],
    ])
  })

  it('reviews 2 pulls, numbered 1 and 2', () => {
    const report = buildReport(facts, guid, rules)
    expect(report.pulls.map((p) => p.pull)).toEqual([1, 2])
    expect(report.left_out).toHaveLength(4)
  })

  it('builds one timeline per reviewed pull', () => {
    expect(buildTimelines(facts, guid, rules)).toHaveLength(2)
  })

  it('counts unclassified abilities over the reviewed pulls only', () => {
    const { pulls } = selectPulls(facts, guid, min)
    const result = unclassifiedAbilities(facts, pulls, abilityLookup(rules))
    expect(result.map((u) => u.encounter)).not.toContain('Testgatekeeper')
    // Rime Shard also hits the mage in pull 5 of the file, which is left out.
    const shard = result.flatMap((u) => u.spells).find((s) => s.name === 'Rime Shard')
    expect(shard).toMatchObject({ pulls: 2, hits: 2 })
    // Over every encounter the dungeon's Gate Slam would show up.
    expect(unclassifiedAbilities(facts, facts.encounters, abilityLookup(rules)).map((u) => u.encounter)).toContain('Testgatekeeper')
  })

  it('lists the raid rogue but not a rogue seen only in a dungeon pull', () => {
    const names = detectPlayers(facts, [loadSpec(rules)]).map((r) => r.name)
    expect(names).toEqual(['Testrogue-Realm-EU'])
    expect(facts.events.some((e) => e.srcName === 'Testother-Realm-EU' && e.spell === 'Garrote')).toBe(true)
  })
})
