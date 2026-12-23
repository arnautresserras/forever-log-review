import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildCard } from '../src/card.ts'
import { createParser } from '../src/core/parse.ts'
import { snippetLine, unclassifiedAbilities } from '../src/core/unclassified.ts'
import { buildFindings } from '../src/specs/deep-sub/findings.ts'
import type { Report } from '../src/specs/deep-sub/report.ts'
import { abilityLookup, encounterRules, tagOf, type EncounterRules } from '../src/core/rules.ts'
import { buildSummary, sourceIn, type EncounterFile, type Source } from '../src/summary.ts'
import { loadRules, loadSpec } from './rules.ts'

const rules = loadRules()
const spec = loadSpec(rules)
const report: Report = JSON.parse(readFileSync('test-logs/guide-tags.oracle.json', 'utf8'))
const parser = createParser()
parser.push(readFileSync('test-logs/guide-tags.txt', 'utf8'))
const facts = parser.finish()
const unclassified = unclassifiedAbilities(facts, facts.encounters, abilityLookup(rules))
const findings = buildFindings(report, rules)
const files: Record<string, EncounterFile> = Object.fromEntries(
  readdirSync('rules/encounters').map((f) => [`../rules/encounters/${f}`, JSON.parse(readFileSync(`rules/encounters/${f}`, 'utf8'))]),
)
const encounterSource = (id: string, name: string) => sourceIn(files, id, name)
const panel = (source: (id: string, name: string) => Source) =>
  buildSummary({ report, findings, unclassified, spec, source }).sections[0].unclassified!

describe('guide tags (plan 011 D7, D8)', () => {
  it('an encounter is found by ID, then by name', () => {
    const byId: EncounterRules = { name: 'Testguide', abilities: {} }
    const both = { ...rules, encounters: { ...rules.encounters, '9002': byId } }
    expect(encounterRules(rules, '9002', 'Testguide')).toBe(rules.encounters.Testguide)
    expect(encounterRules(both, '9002', 'Testguide')).toBe(byId)
    expect(encounterRules(rules, '9002', 'Testother')).toBeUndefined()
  })

  it('a spell ID in abilities wins over the guide entry of the same name, and melee has no tag', () => {
    const enc = rules.encounters.Testguide
    expect(tagOf(enc, 1399905, 'Test Pool')).toBe('unavoidable')
    expect(tagOf(enc, 1399903, 'Test Pool')).toBe('avoidable')
    expect(tagOf(enc, 1399903, 'Test Other')).toBeUndefined()
    expect(tagOf(enc, null, 'Test Pool')).toBeUndefined()
  })

  it('the oracle tags by name, without the hits of the listed ID', () => {
    expect(report.pulls[0].avoidable_hits).toEqual({ 'Test Pool': { me: 3, raid_median: 1, raid_max: 3 } })
    expect(report.pulls[0].tank_hits).toEqual([{ at_s: 15, ability: 'Test Slam', spell_id: 1399904, tank_alive: true }])
  })

  it('the findings and the death recap use the guide', () => {
    expect(findings.map((f) => f.kind)).toEqual(expect.arrayContaining(['avoidable-death', 'avoidable-hits', 'tank-hit-while-tank-alive']))
    const death = buildCard({ report, findings, rules, pull: 1 })!.articles.find((a) => a.kind === 'avoidable-death')!
    const tags = death.deaths!.flatMap((d) => d.recap.map((h) => [h.ability, h.tag]))
    expect(tags).toEqual(expect.arrayContaining([['Test Pool', 'avoidable'], ['Test Slam', 'tank']]))
  })

  it('the panel still lists what only the guide names, and its snippet carries the guide tag', () => {
    const { spells, snippet } = panel(encounterSource)
    expect(spells).toEqual([
      { spellId: 1399903, name: 'Test Pool', hits: 4, pulls: 1, tag: 'avoidable' },
      { spellId: 1399904, name: 'Test Slam', hits: 2, pulls: 1, tag: 'tank' },
    ])
    expect(JSON.parse(`{${snippet}}`)).toEqual({
      '1399903': { name: 'Test Pool', tag: 'avoidable' },
      '1399904': { name: 'Test Slam', tag: 'tank' },
    })
    expect(snippetLine({ spellId: 1, name: 'Test Other' })).toContain('"unavoidable"')
  })

  it('the panel points at the name key and gives the ID to replace it with', () => {
    expect(panel(encounterSource)).toMatchObject({
      target: 'rules/encounters/test-guide.json, under "encounters" → "Testguide" → "abilities"',
      rekey: { from: 'Testguide', to: '9002' },
    })
    expect(encounterSource('3491', 'Chillhowl')).toEqual({ path: 'rules/encounters/barrow-deeps.json', instance: 'The Barrow Deeps', byName: false })
    expect(panel(() => ({ path: 'rules/encounters/x.json' }))).toMatchObject({ target: expect.stringContaining('"9002"'), rekey: undefined })
  })

  it('pasting the snippet confirms the spells: the panel is empty and the tags stay', () => {
    const { snippet, rekey } = panel(encounterSource)
    const { Testguide, ...rest } = rules.encounters
    const pasted = { ...rules, encounters: { ...rest, [rekey!.to]: { ...Testguide, abilities: { ...Testguide.abilities, ...JSON.parse(`{${snippet}}`) } } } }
    expect(unclassifiedAbilities(facts, facts.encounters, abilityLookup(pasted))).toEqual([])
    expect(buildFindings(report, pasted)).toEqual(findings)
  })
})
