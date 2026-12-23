// What a spec hands the shared code (plan 012 D4).
import type { Facts } from '../core/parse.ts'
import type { EncounterRules, Rules, SharedRules } from '../core/rules.ts'
import type { Report, SharedPull } from '../core/shared.ts'
import type { BaseScoreRules, Score } from './score.ts'

export type Tier = 'FIX' | 'WATCH' | 'INFO'

export interface FindingRule { tier: Tier; label: string; icon: string }

// What shared code reads of a spec's rules JSON.
export interface BaseRules extends SharedRules {
  spec: string
  // Names in src/icons.json, like every `icon` below: the class crest and the talent tree.
  class: string
  tree: string
  sources: string[]
  detect_spells: string[]
  // Spell name → the IDs the sim casts it at; any other ID is below top rank (plan 008 D7).
  top_rank: Record<string, number[]>
  findings: Record<string, FindingRule>
  score: BaseScoreRules
}

export interface Finding {
  kind: string
  tier: Tier
  pull: number
  count: number
  value?: number
}

export type Hit = { count: number; value?: number } | undefined

export interface FindingDef<P, R, S extends BaseRules> {
  check: (p: P, rule: R, rules: Rules<S>) => Hit
  evidence: (pulls: P[], rule: R, rules: Rules<S>) => string
  // The per-pull value the trend compares; higher means worse unless `better` is 'up'.
  trend: { of: (p: P, rule: R, rules: Rules<S>) => number | undefined; unit: string; better?: 'up' }
}

// Key order is the order findings, rows and articles are listed in.
export type FindingDefs<P, S extends BaseRules> = { [K in keyof S['findings']]: FindingDef<P, S['findings'][K], S> }

export interface Kpi { label: string; icon?: string; value: string }

// The parts of a boss's night summary that differ per spec.
export interface SummaryContent<P, S extends BaseRules> {
  kpis: (pulls: P[], rules: Rules<S>) => Kpi[]
  // The pull table's aura columns, marked bad below `min_pct`.
  auras: (rules: Rules<S>) => { names: string[]; min_pct: number }
  // The pull table's casts vs possible column; one of the rules' `cooldowns_s`.
  castSpell: (rules: Rules<S>) => string
}

// What a spec's folder exports: `rules` is its own JSON.
export interface SpecModule<P extends SharedPull = SharedPull, S extends BaseRules = BaseRules, T extends object = object> {
  id: string
  rules: S
  buildReport: (facts: Facts, guid: string, rules: Rules<S>) => Report<P>
  buildTimelines: (facts: Facts, guid: string, rules: Rules<S>) => T[]
  buildFindings: (report: Report<P>, rules: Rules<S>) => Finding[]
  scorePull: (p: P, rules: Rules<S>) => Score
  findings: FindingDefs<P, S>
  summary: SummaryContent<P, S>
}

// A spec ready to review with: its rules paired with the encounter files.
export interface Spec extends Omit<SpecModule, 'rules'> { rules: Rules<BaseRules> }

export const withEncounters = (spec: SpecModule, encounters: Record<string, EncounterRules>): Spec => ({
  ...spec,
  rules: { spec: spec.rules, encounters },
})
