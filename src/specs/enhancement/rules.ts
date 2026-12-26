import type { Rules as CoreRules } from '../../core/rules.ts'
import type { CompareRules } from '../../wcl/compare.ts'
import type { BaseScoreRules, ScoreItemRule } from '../score.ts'
import type { SharedFindingRules } from '../shared-findings.ts'
import type { BaseRules, FindingRule } from '../spec.ts'

// Shapes of the rules JSON.
export interface SpecRules extends BaseRules {
  // Of the spells in `cooldowns_s`, the ones that need an item: listed only on a night with a use.
  trinkets: string[]
  // `aura` and `aura_id` are the buff that is ready to spend; `stacks_id` is the one that builds up to it.
  maelstrom: { aura: string; aura_id: number; stacks_id: number; max_stacks: number; spender: string; spend_window_s: number }
  // `slot_spells` use the shocks' cooldown without being shocks (plan 013 D6).
  shocks: { spells: string[]; cooldown_s: number; slot_spells: string[]; idle_mana_pcts: number[] }
  windfury_proc_id: number
  totems: { before_pull_s: number; recall: string }
  self_auras: string[]
  timeline: { lanes: string[] }
  // The comparison with the best similar kills (plan 016).
  compare: CompareRules
  findings: FindingRules
  score: ScoreRules
}

interface ScoreGroupRule<Item extends string> { label: string; items: Record<Item, ScoreItemRule> }

export interface ScoreRules extends BaseScoreRules {
  groups: {
    stormstrike: ScoreGroupRule<'stormstrike_use'>
    maelstrom: ScoreGroupRule<'maelstrom_mean_hold_s'>
    flame_shock: ScoreGroupRule<'flame_shock_uptime'>
    shocks: ScoreGroupRule<'shock_idle_per_min'>
  }
}

// Keyed by finding kind; the limits are plan 013 D8.
export type FindingRules = SharedFindingRules & {
  'stormstrike-held': FindingRule & { min_s: number }
  'maelstrom-held': FindingRule & { min_s: number }
  'flame-shock-uptime': FindingRule & { aura: string; min_pct: number }
  // `min_mana_pct`: one of `shocks.idle_mana_pcts`; the score's idle item reads it too.
  'shock-idle': FindingRule & { min_mana_pct: number; min_s_per_min: number }
  'windfury-gap': FindingRule & { min_s: number }
}

export type Rules = CoreRules<SpecRules>
