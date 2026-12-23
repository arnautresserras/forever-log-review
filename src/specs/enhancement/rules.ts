import type { Rules as CoreRules, SharedRules } from '../../core/rules.ts'

// Shape of the rules JSON.
export interface SpecRules extends SharedRules {
  // The build this spec reviews (plan 013 D2).
  class: string
  tree: string
  maelstrom: { aura_id: number; spender: string; spend_window_s: number }
  // `slot_spells` use the shocks' cooldown without being shocks (plan 013 D6).
  shocks: { spells: string[]; cooldown_s: number; slot_spells: string[]; idle_mana_pcts: number[] }
  windfury_proc_id: number
  totems: { before_pull_s: number; recall: string }
  self_auras: string[]
}

export type Rules = CoreRules<SpecRules>
