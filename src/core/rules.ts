// What shared metrics read of a spec's rules, and the encounter rules every spec shares. The caller
// loads and parses the files (plan 003 D7).
export interface SharedRules {
  // A pull is a raid pull when its ENCOUNTER_START group size is at least this (plan 009 D1).
  pulls: { min_raid_size: number }
  cooldowns_s: Record<string, number>
  uptime_auras: string[]
  death_recap_s: number
}

export interface EncounterRules {
  name: string
  // Its ID on Warcraft Logs, when that is not the combat log's (plan 015 T09).
  wcl_id?: number
  // The names of its boss units; the encounter's own name when absent (plan 011 D1).
  bosses?: string[]
  // Units whose time counts as add time, not boss time (plan 011 D3).
  adds?: string[]
  // Auras that make every ability of the player free while up, name by spell ID.
  free_cast_auras?: Record<string, string>
  // Keyed by spell ID, confirmed by a log.
  abilities: Record<string, { name: string; tag: string }>
  // A guide's tags, keyed by spell name, for spells whose ID no log has confirmed (plan 011 D7).
  guide?: Record<string, { tag: string; source: string }>
}

export interface Rules<Spec extends SharedRules = SharedRules> {
  spec: Spec
  // Keyed by encounter ID, or by name while the ID is unknown (plan 011 D7).
  encounters: Record<string, EncounterRules>
}

export const encounterRules = (rules: Rules, id: string, name: string): EncounterRules | undefined =>
  rules.encounters[id] ?? rules.encounters[name]

// The tag by spell ID, or by name from the guide. A null ID is a melee hit, which has no tag.
export function tagOf(enc: EncounterRules | undefined, spellId: number | null, spell: string): string | undefined {
  if (spellId === null) return undefined
  return (enc?.abilities[spellId] ?? enc?.guide?.[spell])?.tag
}

// What the Unclassified panel asks of a spell: whether its ID is confirmed, and its tag so far.
export const abilityLookup =
  (rules: Rules) =>
  (pull: { id: string; name: string }, spellId: number, spell: string): { confirmed: boolean; tag?: string } => {
    const enc = encounterRules(rules, pull.id, pull.name)
    return { confirmed: enc?.abilities[spellId] !== undefined, tag: tagOf(enc, spellId, spell) }
  }
