// The 0–100 score every spec shares; a spec brings its item values and the items that don't apply.
import type { Rules } from '../core/rules.ts'
import type { SharedPull } from '../core/shared.ts'
import { sum } from '../format.ts'
import type { BaseRules, Spec } from './spec.ts'

export interface ScoreItemRule { label: string; icon: string; baseline: number; zero: number }

// Groups and items in the order they are shown (plan 008 D1, D4).
export interface BaseScoreRules {
  captured: { date: string; source: string; length_s: number; gear: string; talents: string; provisional: boolean }
  // Seconds alive on the boss below which a pull has no score.
  min_alive_s: number
  // A score, or a group's points as a % of its share, is FIX below `watch`, WATCH below `ok`, else OK.
  bands: { watch: number; ok: number }
  groups: Record<string, { label: string; items: Record<string, ScoreItemRule> }>
}

// A skipped item does not apply to the pull: it is worth 0 of 0, and its group's other items share its points.
// A group with every item skipped is worth 0 of 0, and the other groups share its points.
export interface ScoredItem { item: string; value: number; baseline: number; points: number; of: number; skipped?: true }
export interface ScoredGroup { group: string; points: number; of: number; items: ScoredItem[] }
export interface Score { score: number | null; groups: ScoredGroup[] }

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

// Plan 008 D2: one formula for higher- and lower-is-better items, since `zero` may sit on either side.
const earned = (value: number, r: ScoreItemRule, of: number) => of * clamp01((value - r.zero) / (r.baseline - r.zero))

// The score of a pull with `boss_s` seconds on the boss (plan 008 D3). Points stay unrounded.
export function scoreOf(boss_s: number, values: Record<string, Record<string, number>>, skipped: string[], spec: BaseScoreRules): Score {
  if (boss_s < spec.min_alive_s) return { score: null, groups: [] }
  const entries = Object.entries(spec.groups)
  const counted = (g: BaseScoreRules['groups'][string]) => Object.keys(g.items).filter((item) => !skipped.includes(item)).length
  const share = 100 / entries.filter(([, g]) => counted(g) > 0).length
  const groups = entries.map(([group, g]): ScoredGroup => {
    const itemRules = Object.entries(g.items)
    const groupOf = counted(g) > 0 ? share : 0
    const of = groupOf / counted(g)
    const items = itemRules.map(([item, r]): ScoredItem => {
      const value = values[group][item]
      if (skipped.includes(item)) return { item, value, baseline: r.baseline, points: 0, of: 0, skipped: true }
      return { item, value, baseline: r.baseline, points: earned(value, r, of), of }
    })
    return { group, points: sum(items.map((i) => i.points)), of: groupOf, items }
  })
  return { score: Math.round(sum(groups.map((g) => g.points))), groups }
}

export type Band = 'FIX' | 'WATCH' | 'OK'

// `pct` is a score, or a group's or item's points as a % of its `of`.
export function bandOf(pct: number, rules: Rules<BaseRules>): Band {
  const b = rules.spec.score.bands
  return pct >= b.ok ? 'OK' : pct >= b.watch ? 'WATCH' : 'FIX'
}

// The pulls' scores averaged with boss time as the weight, whole; null if none is scored (plan 008 D9,
// plan 011 D4).
export function meanScore(pulls: SharedPull[], spec: Spec): number | null {
  const scored = pulls.flatMap((p) => {
    const s = spec.scorePull(p, spec.rules).score
    return s === null ? [] : [{ s, w: p.boss_s }]
  })
  if (!scored.length) return null
  return Math.round(sum(scored.map((x) => x.s * x.w)) / sum(scored.map((x) => x.w)))
}
