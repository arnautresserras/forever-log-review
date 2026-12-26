// What a spec hands the shared code (plan 012 D4).
import type { Article, CardKpi, FactGroup } from '../card.ts'
import type { Facts } from '../core/parse.ts'
import type { EncounterRules, Rules, SharedRules } from '../core/rules.ts'
import type { Report, SharedPull } from '../core/shared.ts'
import type { TimelineContent } from '../timeline.ts'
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
  // The pull table's aura columns.
  auras: (rules: Rules<S>) => UptimeLimit
  // The pull table's casts vs possible column; one of the rules' `cooldowns_s`.
  castSpell: (rules: Rules<S>) => string
  // For a column that counts more than that spell, which then gives only the icon.
  castCounts?: { label: string; of: (p: P, rules: Rules<S>) => { casts: number; possible: number } }
}

// What every spec's stored timeline has, in seconds from pull start; the rest is the spec's own.
export interface SharedTimeline {
  alive: [number, number][]
  // Add time, not clipped to alive time (plan 011 D3).
  adds: [number, number][]
}

// One pull's card, as its spec's builders see it. `fired` holds the pull's findings by kind.
export interface CardCtx<P extends SharedPull = SharedPull, S extends BaseRules = BaseRules> {
  p: P
  report: Report<P>
  findings: Finding[]
  fired: Map<string, Finding>
  rules: Rules<S>
}

// Without `icons`, the article shows the rule's own.
export type BuiltArticle = Omit<Article, 'tier' | 'kind' | 'icons'> & { icons?: string[] }
// Undefined when another kind's article covers the finding.
export type ArticleBuilder<P extends SharedPull, S extends BaseRules> = (c: CardCtx<P, S>, f: Finding) => BuiltArticle | undefined

// The uptimes marked bad: below one line or each aura's own, or while a finding fires that judges more than the uptime itself.
export type UptimeLimit = { names: string[]; min_pct: number } | { min_pct: Record<string, number> } | { names: string[]; finding: string }

export const limitNames = (l: UptimeLimit): string[] => ('names' in l ? l.names : Object.keys(l.min_pct))

// The aura's line, undefined when it has none.
export function lineOf(l: UptimeLimit, aura: string): number | undefined {
  if ('finding' in l) return undefined
  if (!('names' in l)) return l.min_pct[aura]
  return l.names.includes(aura) ? l.min_pct : undefined
}

type ScoreFormats<G extends BaseScoreRules['groups']> = { [K in keyof G]: Record<keyof G[K]['items'], (v: number) => string> }

// The parts of a pull card that differ per spec.
export interface CardContent<P extends SharedPull, S extends BaseRules> {
  // Shown after DPS and raid rank.
  kpis: (c: CardCtx<P, S>) => CardKpi[]
  articles: { [K in keyof S['findings']]: ArticleBuilder<P, S> }
  // Kinds this pull can't be checked for, so they don't show as passed.
  unchecked: (p: P) => (keyof S['findings'])[]
  uptimeLine: (rules: Rules<S>) => UptimeLimit
  // How each score item's value and baseline read.
  scoreFormats: ScoreFormats<S['score']['groups']>
  // Shown instead of a skipped score item's value.
  skippedItem: string
  // How a return to life reads on the timeline and in the outcome line.
  newLife: { marker: string; outcome: string }
  // The timeline marker of a feign, for a spec that can feign.
  feignMarker?: string
  // Numbers shown and never judged.
  facts?: (c: CardCtx<P, S>) => FactGroup[]
}

// What a spec's folder exports: `rules` is its own JSON.
export interface SpecModule<P extends SharedPull = SharedPull, S extends BaseRules = BaseRules, T extends SharedTimeline = SharedTimeline> {
  id: string
  rules: S
  // A pull in another build holds the shared keys only, and has no timeline (plan 013 D3).
  buildReport: (facts: Facts, guid: string, rules: Rules<S>) => Report<P | SharedPull>
  buildTimelines: (facts: Facts, guid: string, rules: Rules<S>) => (T | undefined)[]
  // The array keys of its stored timeline besides SharedTimeline's, which an import checks.
  timelineKeys: string[]
  buildFindings: (report: Report<P | SharedPull>, rules: Rules<S>) => Finding[]
  scorePull: (p: P, rules: Rules<S>) => Score
  findings: FindingDefs<P, S>
  // The damage shown, when it is more than the player's own hits: DPS while alive, and each source's % of it.
  damage?: (p: P) => { dps: number; share: Record<string, number> }
  // The value of each of its rules' `compare.extras`, null when unknown. A `kill` comes from Warcraft Logs, which can lack
  // what the player's `own` log has.
  extras?: (p: P, rules: Rules<S>, side: 'own' | 'kill') => Record<string, number | null>
  summary: SummaryContent<P, S>
  card: CardContent<P, S>
  timeline: (p: P, tl: T, rules: Rules<S>) => TimelineContent
}

// A spec ready to review with: its rules paired with the encounter files.
export interface Spec extends Omit<SpecModule, 'rules'> { rules: Rules<BaseRules> }

// The DPS and damage share the card and the night table show.
export const shownDamage = (p: SharedPull, spec: Spec): { dps: number; share: Record<string, number> } =>
  spec.damage?.(p) ?? { dps: p.boss_dps_alive, share: p.damage_share }

export const withEncounters = (spec: SpecModule, encounters: Record<string, EncounterRules>): Spec => ({
  ...spec,
  rules: { spec: spec.rules, encounters },
})
