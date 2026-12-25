import type { Rules as CoreRules } from '../../core/rules.ts'
import type { BaseScoreRules, ScoreItemRule } from '../score.ts'
import type { SharedFindingRules } from '../shared-findings.ts'
import type { BaseRules, FindingRule } from '../spec.ts'

// Shapes of the rules JSON.
export interface SpecRules extends BaseRules {
  tracked_finishers: string[]
  bleed_context_auras: string[]
  cp_cap: number
  energy_cap: number
  death_mark_wait_min_s: number
  death_mark_ready_cp: number
  // Cast lanes in order; every other cast goes on one "Other" lane (plan 007 D5).
  timeline: { lanes: string[] }
  // `crippling_aura`: the poison a pull can be played with instead (plan 011 D6).
  deadly: { aura: string; crippling_aura: string; max_stacks: number; swing_window_s: number; movement_gap_s: number }
  // Casts of consumables and of items with a cooldown, by name, for the comparison with top kills (plan 015 D5).
  compare: { consumables: string[]; items: string[] }
  findings: FindingRules
  score: ScoreRules
}

interface ScoreGroupRule<Item extends string> { label: string; items: Record<Item, ScoreItemRule> }

// Groups and items in the order they are shown (plan 008 D1, D4).
export interface ScoreRules extends BaseScoreRules {
  groups: {
    uptimes: ScoreGroupRule<
      'garrote_uptime' | 'rupture_uptime' | 'hemorrhage_uptime' | 'death_mark_uptime' | 'deadly_at_5'
    >
    cooldowns: ScoreGroupRule<'death_mark_use' | 'shank_use'>
    dm_timing: ScoreGroupRule<'held_4cp_per_min' | 'rupture_while_ready_per_min' | 'first_death_mark_s'>
    waste: ScoreGroupRule<'energy_capped_pct' | 'cp_wasted_per_min'>
  }
}

// Keyed by finding kind (plan 004 D1).
export type FindingRules = SharedFindingRules & {
  // Seconds at cp_cap; `dm-wait-near` counts those at death_mark_ready_cp or more, in the other waits.
  'dm-wait': FindingRule & { min_s: number }
  'rupture-while-dm-ready': FindingRule
  'late-first-dm': FindingRule & { max_s: number; guide_s: number }
  'deadly-drop-in-melee': FindingRule
  'energy-capped': FindingRule & { max_pct: number }
  'bleed-uptime': FindingRule & { min_pct: Record<string, number> }
  'dm-wait-near': FindingRule & { min_s: number }
  'wasted-cp': FindingRule
  'shank-late': FindingRule & { spell: string; max_mean_s: number }
}

export type Rules = CoreRules<SpecRules>
