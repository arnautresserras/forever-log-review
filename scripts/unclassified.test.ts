import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createParser } from '../src/core/parse.ts'
import { snippetLine, unclassifiedAbilities } from '../src/core/unclassified.ts'
import { abilityLookup } from '../src/specs/deep-sub/rules.ts'
import { loadRules } from './rules.ts'

const rules = loadRules()
const barrow = JSON.parse(readFileSync('rules/encounters/barrow-deeps.json', 'utf8')).encounters as Record<string, { abilities: Record<string, unknown> }>

function unclassified(name: string) {
  const parser = createParser()
  parser.push(readFileSync(`test-logs/${name}.txt`, 'utf8'))
  const facts = parser.finish()
  return unclassifiedAbilities(facts, facts.encounters, abilityLookup(rules))
}

describe('unclassifiedAbilities', () => {
  // early-death has a third Frost Breath 1 s before the pull, which must not count.
  it.each([['battle-rez', 2], ['early-death', 1]])('%s lists Frost Breath with %i hits', (name, hits) => {
    const result = unclassified(name)
    expect(result).toHaveLength(1)
    expect(result[0].spells).toEqual([{ spellId: 1300001, name: 'Frost Breath', hits, pulls: 1 }])
  })

  it('lists an untagged spell with no source unit', () => {
    const parser = createParser()
    parser.push(readFileSync('test-logs/ground-effect.txt', 'utf8'))
    const facts = parser.finish()
    expect(unclassifiedAbilities(facts, facts.encounters, abilityLookup(rules))).toEqual([])
    expect(unclassifiedAbilities(facts, facts.encounters, abilityLookup({ ...rules, encounters: {} }))[0].spells).toEqual([
      { spellId: 1306262, name: 'Unstable Amethyst', hits: 4, pulls: 1 },
    ])
  })

  it('lists no spell ID that barrow-deeps.json classifies', () => {
    for (const name of ['battle-rez', 'early-death']) {
      for (const { encounterId, spells } of unclassified(name)) {
        for (const s of spells) expect(Object.keys(barrow[encounterId]?.abilities ?? {})).not.toContain(String(s.spellId))
      }
    }
  })

  it('snippetLine parses as JSON inside braces', () => {
    const spell = unclassified('battle-rez')[0].spells[0]
    expect(JSON.parse(`{${snippetLine(spell)}}`)).toEqual({ '1300001': { name: 'Frost Breath', tag: 'unavoidable' } })
  })
})
