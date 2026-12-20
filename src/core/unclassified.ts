import type { Encounter, Facts } from './parse.ts'
import { pullEvents, raidMembers } from './pull.ts'

export interface UnclassifiedSpell {
  spellId: number
  name: string
  hits: number
  pulls: number
}

export interface UnclassifiedEncounter {
  encounterId: string
  encounter: string
  spells: UnclassifiedSpell[]
}

const DAMAGE = new Set(['SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE'])

// Creature spells that hit a pull's raid member and have no entry in that encounter's rules (plan 004
// D8), over the reviewed `pulls` only (plan 009 D3).
export function unclassifiedAbilities(
  facts: Facts,
  pulls: Encounter[],
  encounters: Record<string, { abilities: Record<string, unknown> }>,
): UnclassifiedEncounter[] {
  const byEnc = new Map<string, { encounter: string; spells: Map<number, UnclassifiedSpell> }>()
  for (const enc of pulls) {
    const known = encounters[enc.id]?.abilities ?? {}
    const events = pullEvents(facts, enc)
    const raid = new Set(raidMembers(events))
    const hitHere = new Set<number>()
    let group = byEnc.get(enc.id)
    if (!group) byEnc.set(enc.id, (group = { encounter: enc.name, spells: new Map() }))
    for (const e of events) {
      if (!DAMAGE.has(e.kind) || !raid.has(e.dst)) continue
      if (!e.src.startsWith('Creature-') && !e.src.startsWith('Vehicle-')) continue
      const id = e.spellId as number
      if (String(id) in known) continue
      let spell = group.spells.get(id)
      if (!spell) group.spells.set(id, (spell = { spellId: id, name: e.spell as string, hits: 0, pulls: 0 }))
      spell.hits++
      if (!hitHere.has(id)) {
        hitHere.add(id)
        spell.pulls++
      }
    }
  }
  return [...byEnc].filter(([, g]) => g.spells.size > 0).map(([encounterId, g]) => ({
    encounterId,
    encounter: g.encounter,
    spells: [...g.spells.values()].sort((a, b) => b.hits - a.hits),
  }))
}

// One entry for the `abilities` object of rules/encounters/*.json.
export const snippetLine = (spell: Pick<UnclassifiedSpell, 'spellId' | 'name'>): string =>
  `${JSON.stringify(String(spell.spellId))}: { "name": ${JSON.stringify(spell.name)}, "tag": "unavoidable" }`
