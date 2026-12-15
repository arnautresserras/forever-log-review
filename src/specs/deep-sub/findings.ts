import { round1 } from './num.ts'
import type { Pull, Report } from './report.ts'
import type { FindingRules, Rules, Tier } from './rules.ts'

export type FindingKind = keyof FindingRules

export interface Finding {
  kind: FindingKind
  tier: Tier
  pull: number
  count: number
  value?: number
}

type Hit = { count: number; value?: number } | undefined
type Check<K extends FindingKind> = (p: Pull, rule: FindingRules[K], rules: Rules) => Hit

const counted = (count: number): Hit => (count > 0 ? { count } : undefined)
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

// Key order is the order findings are listed in within a pull.
const checks: { [K in FindingKind]: Check<K> } = {
  'dm-wait': (p, r) => {
    const held = p.death_mark_waits.map((w) => w.ready_4cp_s).filter((s) => s >= r.min_s)
    return held.length ? { count: held.length, value: Math.max(...held) } : undefined
  },
  'rupture-while-dm-ready': (p) => counted(p.death_mark_waits.filter((w) => w.rupture_while_ready).length),
  'late-first-dm': (p, r) => (p.first_death_mark_s > r.max_s ? { count: 1, value: p.first_death_mark_s } : undefined),
  // A `tank` ability never counts here: tank hits are their own finding (plan 004 D6).
  'avoidable-death': (p, _r, rules) => {
    const abilities = rules.encounters[p.encounter_id]?.abilities ?? {}
    const avoidable = (id: number | null) => id !== null && abilities[id]?.tag === 'avoidable'
    return counted(p.deaths.filter((d) => d.recap.some((h) => avoidable(h.spell_id))).length)
  },
  // Null means no tank could be identified, which counts as a tank being up (plan 004 D6).
  'tank-hit-while-tank-alive': (p) => counted(p.tank_hits.filter((h) => h.tank_alive !== false).length),
  'deadly-drop-in-melee': (p) => counted(p.deadly.drops.filter((d) => d.cause === 'in_melee').length),
  'energy-capped': (p, r) => {
    if (p.alive_s === 0) return undefined
    const pct = round1((p.energy_capped_s / p.alive_s) * 100)
    return pct > r.max_pct ? { count: 1, value: pct } : undefined
  },
  'bleed-uptime': (p, r) => {
    if (p.alive_s === 0) return undefined
    const low = r.auras.map((a) => p.uptime_pct[a]).filter((u) => u !== undefined && u < r.min_pct)
    return low.length ? { count: low.length, value: Math.min(...low) } : undefined
  },
  'dm-wait-near': (p, r) =>
    counted(p.death_mark_waits.filter((w) => w.ready_4cp_s >= r.min_s && w.ready_4cp_s < r.max_s).length),
  'wasted-cp': (p) => {
    const wasted = round1(sum(Object.values(p.cp_wasted)))
    return wasted > 0 ? { count: 1, value: wasted } : undefined
  },
  'shank-late': (p, r) => {
    const late = p.lateness_s[r.spell] ?? []
    if (!late.length) return undefined
    const mean = round1(sum(late) / late.length)
    return mean > r.max_mean_s ? { count: 1, value: mean } : undefined
  },
  'ghostly-strike-late': (p, r) => counted((p.lateness_s[r.spell] ?? []).filter((s) => s > 0).length),
  'casts-vs-possible': (p) => (p.alive_s > 0 ? { count: 1 } : undefined),
}

const kinds = Object.keys(checks) as FindingKind[]

function check<K extends FindingKind>(kind: K, p: Pull, rules: Rules): Finding | undefined {
  const rule = rules.spec.findings[kind]
  const hit = checks[kind](p, rule, rules)
  return hit && { kind, tier: rule.tier, pull: p.pull, ...hit }
}

// The D7 findings of every pull, in pull order. Kinds, tiers and thresholds come from the rules.
export function buildFindings(report: Report, rules: Rules): Finding[] {
  return report.pulls.flatMap((p) => kinds.flatMap((k) => check(k, p, rules) ?? []))
}
