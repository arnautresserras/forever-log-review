// Shapes of the rules JSON. The caller loads and parses the files (plan 003 D7).
export interface SpecRules {
  spec: string
  // Names in src/icons.json, like every `icon` below: the class crest and the talent tree.
  class: string
  tree: string
  sources: string[]
  detect_spells: string[]
  // A pull is a raid pull when its ENCOUNTER_START group size is at least this (plan 009 D1).
  pulls: { min_raid_size: number }
  cooldowns_s: Record<string, number>
  tracked_finishers: string[]
  uptime_auras: string[]
  bleed_context_auras: string[]
  cp_cap: number
  energy_cap: number
  death_mark_wait_min_s: number
  death_mark_ready_cp: number
  death_recap_s: number
  // Cast lanes in order; every other cast goes on one "Other" lane (plan 007 D5).
  timeline: { lanes: string[] }
  // `crippling_aura`: the poison a pull can be played with instead (plan 011 D6).
  deadly: { aura: string; crippling_aura: string; max_stacks: number; swing_window_s: number; movement_gap_s: number }
  // Spell name → the IDs the sim casts it at; any other ID is below top rank (plan 008 D7).
  top_rank: Record<string, number[]>
  findings: FindingRules
  score: ScoreRules
}

export interface ScoreItemRule { label: string; icon: string; baseline: number; zero: number }

interface ScoreGroupRule<Item extends string> { label: string; items: Record<Item, ScoreItemRule> }

// Groups and items in the order they are shown (plan 008 D1, D4).
export interface ScoreRules {
  captured: { date: string; source: string; length_s: number; gear: string; talents: string; provisional: boolean }
  // Seconds alive on the boss below which a pull has no score.
  min_alive_s: number
  // A score, or a group's points as a % of its share, is FIX below `watch`, WATCH below `ok`, else OK.
  bands: { watch: number; ok: number }
  groups: {
    uptimes: ScoreGroupRule<
      'garrote_uptime' | 'rupture_uptime' | 'hemorrhage_uptime' | 'death_mark_uptime' | 'deadly_at_5'
    >
    cooldowns: ScoreGroupRule<'death_mark_use' | 'shank_use'>
    dm_timing: ScoreGroupRule<'held_4cp_per_min' | 'rupture_while_ready_per_min' | 'first_death_mark_s'>
    waste: ScoreGroupRule<'energy_capped_pct' | 'cp_wasted_per_min'>
  }
}

export type Tier = 'FIX' | 'WATCH' | 'INFO'

interface Kind { tier: Tier; label: string; icon: string }

// Keyed by finding kind, in the order findings are listed (plan 004 D1).
export interface FindingRules {
  'dm-wait': Kind & { min_s: number }
  'rupture-while-dm-ready': Kind
  'late-first-dm': Kind & { max_s: number; guide_s: number }
  'avoidable-death': Kind
  // Hits above the raid median, in one pull, from which an ability counts (plan 011 D10).
  'avoidable-hits': Kind & { over_median: number }
  'tank-hit-while-tank-alive': Kind
  'deadly-drop-in-melee': Kind
  'energy-capped': Kind & { max_pct: number }
  'bleed-uptime': Kind & { auras: string[]; min_pct: number }
  'dm-wait-near': Kind & { min_s: number; max_s: number }
  'wasted-cp': Kind
  'shank-late': Kind & { spell: string; max_mean_s: number }
  'casts-vs-possible': Kind & { spell: string }
  'low-rank': Kind
  'add-time': Kind
}

export interface EncounterRules {
  name: string
  // The names of its boss units; the encounter's own name when absent (plan 011 D1).
  bosses?: string[]
  // Units whose time counts as add time, not boss time (plan 011 D3).
  adds?: string[]
  // Keyed by spell ID, confirmed by a log.
  abilities: Record<string, { name: string; tag: string }>
  // A guide's tags, keyed by spell name, for spells whose ID no log has confirmed (plan 011 D7).
  guide?: Record<string, { tag: string; source: string }>
}

export interface Rules {
  spec: SpecRules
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
