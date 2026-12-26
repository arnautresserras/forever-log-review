import type { Rules as CoreRules } from '../../core/rules.ts'
import type { CompareRules } from '../../wcl/compare.ts'
import type { BaseScoreRules, ScoreItemRule } from '../score.ts'
import type { SharedFindingRules } from '../shared-findings.ts'
import type { BaseRules, FindingRule } from '../spec.ts'

// Shapes of the rules JSON.
export interface SpecRules extends BaseRules {
  mana_costs: Record<string, number>
  auto_shot: { spell: string; min_gap_s: number }
  sting: string
  held_cooldowns: string[]
  // These share one cooldown (plan 014 D4); the first names its length and cost.
  hawk_slot: string[]
  aimed_shot: { spell: string; top_id: number; top_mana: number; low_id: number; low_mana: number }
  pet: { hawk_summon: string; dismiss: string; min_idle_s: number }
  support: { mark: string; trueshot: string; aspect_prefix: string }
  // Listed only on a night with a use: the player may not own them.
  trinkets: string[]
  mana_items: string[]
  // The timeline's buff rows, besides the aspects: the ones on the player, and the ones the log puts on the pet.
  timeline: { self_buffs: string[]; pet_buffs: string[] }
  // The comparison with the best similar kills (plan 016).
  compare: CompareRules
  findings: FindingRules
  score: ScoreRules
}

interface ScoreGroupRule<Item extends string> { label: string; items: Record<Item, ScoreItemRule> }

export interface ScoreRules extends BaseScoreRules {
  groups: {
    auto_shot: ScoreGroupRule<'auto_shot_gap_per_min'>
    serpent_sting: ScoreGroupRule<'serpent_sting_uptime'>
    cooldowns: ScoreGroupRule<'bestial_wrath_hold_s' | 'rapid_fire_hold_s'>
    hawk_slot: ScoreGroupRule<'hawk_idle_per_min'>
  }
}

// Keyed by finding kind; the limits are plan 014 D11. `casts-vs-possible` counts the hawk slot, not one spell.
export type FindingRules = Omit<SharedFindingRules, 'casts-vs-possible'> & {
  'sting-uptime': FindingRule & { min_pct: number }
  'cooldown-held': FindingRule & { min_s: number }
  'pet-death': FindingRule
  'auto-shot-gaps': FindingRule & { min_s_per_min: number }
  'hawk-idle': FindingRule & { min_s_per_min: number }
  'aimed-idle': FindingRule & { min_s_per_min: number }
  'pet-idle': FindingRule & { min_s: number }
  // `tip_min_s`: ready time that only rank 1's mana covered, from which the card suggests it (plan 014 D15).
  'aimed-mana': FindingRule & { tip_min_s: number }
  'casts-vs-possible': FindingRule
}

export type Rules = CoreRules<SpecRules>
