import type { Build } from '../../core/build.ts'
import type { Rules as CoreRules, SharedRules } from '../../core/rules.ts'

// Shapes of the rules JSON.
export interface SpecRules extends SharedRules, Build {
  mana_costs: Record<string, number>
  auto_shot: { spell: string; min_gap_s: number }
  sting: string
  held_cooldowns: string[]
  // These share one cooldown (plan 014 D4); the first names its length and cost.
  hawk_slot: string[]
  aimed_shot: { spell: string; top_id: number; top_mana: number; low_id: number; low_mana: number }
  pet: { hawk_summon: string; dismiss: string; min_idle_s: number }
  support: { mark: string; trueshot: string; aspect_prefix: string }
  mana_items: string[]
}

export type Rules = CoreRules<SpecRules>
