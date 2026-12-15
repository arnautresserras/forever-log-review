// Shapes of the rules JSON. The caller loads and parses the files (plan 003 D7).
export interface SpecRules {
  spec: string
  sources: string[]
  detect_spells: string[]
  cooldowns_s: Record<string, number>
  tracked_finishers: string[]
  uptime_auras: string[]
  bleed_context_auras: string[]
  cp_cap: number
  energy_cap: number
  death_mark_wait_min_s: number
  death_mark_ready_cp: number
  death_recap_s: number
  deadly: { aura: string; max_stacks: number; swing_window_s: number; movement_gap_s: number }
}

export interface EncounterRules {
  name: string
  abilities: Record<string, { name: string; tag: string }>
}

export interface Rules {
  spec: SpecRules
  encounters: Record<string, EncounterRules>
}
