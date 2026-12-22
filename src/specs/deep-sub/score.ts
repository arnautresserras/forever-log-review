import type { Pull } from './report.ts'
import type { Rules, ScoreItemRule, ScoreRules } from './rules.ts'

type Groups = ScoreRules['groups']
export type ScoreGroupKey = keyof Groups
export type ItemValues = { [G in ScoreGroupKey]: Record<keyof Groups[G]['items'], number> }

// A skipped item does not apply to the pull: it is worth 0 of 0, and its group's other items share its points.
export interface ScoredItem { item: string; value: number; baseline: number; points: number; of: number; skipped?: true }
export interface ScoredGroup { group: ScoreGroupKey; points: number; of: number; items: ScoredItem[] }
export interface Score { score: number | null; groups: ScoredGroup[] }

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))

// No possible cast means nothing was missed.
function use(p: Pull, spell: string): number {
  const possible = p.possible[spell]
  return possible === 0 ? 1 : p.casts_on_boss[spell] / possible
}

// Each item's raw value. Rates are per minute, so long and short pulls compare (plan 008 D1): of boss
// time, except wasted CP, which add time also earns and spends (plan 011 D4).
export function scoreItems(p: Pull): ItemValues {
  const perMin = (x: number, s: number) => x / (s / 60)
  return {
    uptimes: {
      garrote_uptime: p.uptime_pct['Garrote'],
      rupture_uptime: p.uptime_pct['Rupture'],
      hemorrhage_uptime: p.uptime_pct['Hemorrhage'],
      death_mark_uptime: p.uptime_pct['Death Mark'],
      deadly_at_5: p.deadly.pct_at_5,
    },
    cooldowns: { death_mark_use: use(p, 'Death Mark'), shank_use: use(p, 'Shank') },
    dm_timing: {
      held_4cp_per_min: perMin(sum(p.death_mark_waits.map((w) => w.ready_4cp_s)), p.boss_s),
      rupture_while_ready_per_min: perMin(p.death_mark_waits.filter((w) => w.rupture_while_ready).length, p.boss_s),
      first_death_mark_s: p.first_death_mark_s,
    },
    waste: {
      energy_capped_pct: (p.energy_capped_s / p.boss_s) * 100,
      cp_wasted_per_min: perMin(sum(Object.values(p.cp_wasted)), p.alive_s),
    },
  }
}

// Plan 008 D2: one formula for higher- and lower-is-better items, since `zero` may sit on either side.
const earned = (value: number, r: ScoreItemRule, of: number) => of * clamp01((value - r.zero) / (r.baseline - r.zero))

// Left out on a pull played with Crippling Poison instead, a team call (plan 011 D6).
const DEADLY_ITEM: keyof Groups['uptimes']['items'] = 'deadly_at_5'

// The pull's 0–100 score against the sim baseline (plan 008 D3). Points stay unrounded.
export function scorePull(p: Pull, rules: Rules): Score {
  const spec = rules.spec.score
  if (p.boss_s < spec.min_alive_s) return { score: null, groups: [] }
  const values = scoreItems(p) as Record<ScoreGroupKey, Record<string, number>>
  const entries = Object.entries(spec.groups) as [ScoreGroupKey, { items: Record<string, ScoreItemRule> }][]
  const groupOf = 100 / entries.length
  const groups = entries.map(([group, g]): ScoredGroup => {
    const itemRules = Object.entries(g.items)
    const skipped = (item: string) => p.crippling_only && item === DEADLY_ITEM
    const of = groupOf / itemRules.filter(([item]) => !skipped(item)).length
    const items = itemRules.map(([item, r]): ScoredItem => {
      const value = values[group][item]
      if (skipped(item)) return { item, value, baseline: r.baseline, points: 0, of: 0, skipped: true }
      return { item, value, baseline: r.baseline, points: earned(value, r, of), of }
    })
    return { group, points: sum(items.map((i) => i.points)), of: groupOf, items }
  })
  return { score: Math.round(sum(groups.map((g) => g.points))), groups }
}

export type Band = 'FIX' | 'WATCH' | 'OK'

// `pct` is a score, or a group's or item's points as a % of its `of`.
export function bandOf(pct: number, rules: Rules): Band {
  const b = rules.spec.score.bands
  return pct >= b.ok ? 'OK' : pct >= b.watch ? 'WATCH' : 'FIX'
}

// The pulls' scores averaged with boss time as the weight, whole; null if none is scored (plan 008 D9,
// plan 011 D4).
export function meanScore(pulls: Pull[], rules: Rules): number | null {
  const scored = pulls.flatMap((p) => {
    const s = scorePull(p, rules).score
    return s === null ? [] : [{ s, w: p.boss_s }]
  })
  if (!scored.length) return null
  return Math.round(sum(scored.map((x) => x.s * x.w)) / sum(scored.map((x) => x.w)))
}
