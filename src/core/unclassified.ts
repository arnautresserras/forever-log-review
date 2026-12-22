import type { Encounter, Facts } from './parse.ts'
import { hostile, pullEvents, raidMembers } from './pull.ts'

export interface UnclassifiedSpell {
  spellId: number
  name: string
  hits: number
  pulls: number
  // From a guide, matched by name (plan 011 D8).
  tag?: string
}

export interface UnclassifiedEncounter {
  encounterId: string
  encounter: string
  spells: UnclassifiedSpell[]
}

const DAMAGE = new Set(['SPELL_DAMAGE', 'SPELL_PERIODIC_DAMAGE'])

// What the rules say of a spell in an encounter: `confirmed` when they list its ID.
export type AbilityLookup = (enc: Encounter, spellId: number, spell: string) => { confirmed: boolean; tag?: string }

// Hostile spells that hit a pull's raid member and whose ID that encounter's rules lack (plan 004
// D8), over the reviewed `pulls` only (plan 009 D3).
export function unclassifiedAbilities(
  facts: Facts,
  pulls: Encounter[],
  lookup: AbilityLookup,
): UnclassifiedEncounter[] {
  const byEnc = new Map<string, { encounter: string; spells: Map<number, UnclassifiedSpell> }>()
  for (const enc of pulls) {
    const events = pullEvents(facts, enc)
    const raid = new Set(raidMembers(events))
    const hitHere = new Set<number>()
    let group = byEnc.get(enc.id)
    if (!group) byEnc.set(enc.id, (group = { encounter: enc.name, spells: new Map() }))
    for (const e of events) {
      if (!DAMAGE.has(e.kind) || !raid.has(e.dst) || !hostile(e.src)) continue
      const id = e.spellId as number
      const name = e.spell as string
      const { confirmed, tag } = lookup(enc, id, name)
      if (confirmed) continue
      let spell = group.spells.get(id)
      if (!spell) group.spells.set(id, (spell = { spellId: id, name, hits: 0, pulls: 0, tag }))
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
export const snippetLine = (spell: Pick<UnclassifiedSpell, 'spellId' | 'name' | 'tag'>): string =>
  `${JSON.stringify(String(spell.spellId))}: { "name": ${JSON.stringify(spell.name)}, "tag": ${JSON.stringify(spell.tag ?? 'unavoidable')} }`
