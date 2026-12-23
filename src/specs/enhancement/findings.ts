import { round1 } from '../../core/num.ts'
import type { Report } from '../../core/shared.ts'
import { f1, plural } from '../../format.ts'
import { extreme, findingsOf, sharedFindings } from '../shared-findings.ts'
import type { Finding, FindingDef, FindingDefs, FindingRule } from '../spec.ts'
import type { OwnPull } from './report.ts'
import type { FindingRules, Rules, SpecRules } from './rules.ts'

export type FindingKind = keyof FindingRules

// Rates and uptimes mean nothing on a pull with no boss time.
const onBoss = (of: (p: OwnPull) => number) => (p: OwnPull) => (p.boss_s > 0 ? of(p) : undefined)

// Seconds per boss minute the shock slot was free with at least `minManaPct` mana (plan 013 D6).
export const idlePerMin = (p: OwnPull, minManaPct: number) => p.shock_idle_s[minManaPct] / (p.boss_s / 60)

const longestGap = onBoss((p) => p.windfury.longest_gap_s)

// Holds of at least the rule's `min_s`.
const heldFinding = (holds: (p: OwnPull) => { held_s: number }[]): FindingDef<OwnPull, FindingRule & { min_s: number }, SpecRules> => {
  const long = (p: OwnPull, min: number) => holds(p).map((h) => h.held_s).filter((s) => s >= min)
  return {
    check: (p, r) => {
      const held = long(p, r.min_s)
      return held.length ? { count: held.length, value: Math.max(...held) } : undefined
    },
    evidence: (pulls, r) => {
      const n = pulls.flatMap((p) => long(p, r.min_s)).length
      const top = extreme(pulls, (p) => (holds(p).length ? Math.max(...holds(p).map((h) => h.held_s)) : undefined), (a, b) => a > b)
      return n && top ? `${plural(n, 'hold')}; longest ${f1(top.value)} s (pull ${top.pull})` : 'no holds'
    },
    trend: { of: (p, r) => long(p, r.min_s).length, unit: '' },
  }
}

// Key order is the order findings, rows and articles are listed in.
export const findings: FindingDefs<OwnPull, SpecRules> = {
  'stormstrike-held': heldFinding((p) => p.stormstrike_holds),
  'maelstrom-held': heldFinding((p) => p.maelstrom_holds),
  'flame-shock-uptime': {
    check: (p, r) => {
      const pct = onBoss((q) => q.uptime_pct[r.aura])(p)
      return pct !== undefined && pct < r.min_pct ? { count: 1, value: pct } : undefined
    },
    evidence: (pulls, r) => {
      const low = extreme(pulls, onBoss((p) => p.uptime_pct[r.aura]), (a, b) => a < b)
      return low ? `lowest ${f1(low.value)}% (pull ${low.pull})` : '—'
    },
    trend: { of: (p, r) => onBoss((q) => q.uptime_pct[r.aura])(p), unit: '%', better: 'up' },
  },
  'shock-idle': {
    check: (p, r) => {
      const idle = onBoss((q) => round1(idlePerMin(q, r.min_mana_pct)))(p)
      return idle !== undefined && idle >= r.min_s_per_min ? { count: 1, value: idle } : undefined
    },
    evidence: (pulls, r) => {
      const worst = extreme(pulls, onBoss((p) => idlePerMin(p, r.min_mana_pct)), (a, b) => a > b)
      return worst ? `worst ${f1(worst.value)} s per minute (pull ${worst.pull})` : '—'
    },
    trend: { of: (p, r) => onBoss((q) => idlePerMin(q, r.min_mana_pct))(p), unit: ' s/min' },
  },
  'windfury-gap': {
    check: (p, r) => {
      const gap = longestGap(p)
      return gap !== undefined && gap >= r.min_s ? { count: 1, value: gap } : undefined
    },
    evidence: (pulls) => {
      const worst = extreme(pulls, longestGap, (a, b) => a > b)
      return worst ? `longest ${f1(worst.value)} s (pull ${worst.pull})` : '—'
    },
    trend: { of: longestGap, unit: ' s' },
  },
  'avoidable-death': sharedFindings['avoidable-death'],
  'avoidable-hits': sharedFindings['avoidable-hits'],
  'tank-hit-while-tank-alive': sharedFindings['tank-hit-while-tank-alive'],
  'casts-vs-possible': sharedFindings['casts-vs-possible'],
  'low-rank': sharedFindings['low-rank'],
  'add-time': sharedFindings['add-time'],
}

export const buildFindings = (report: Report<OwnPull>, rules: Rules): Finding[] => findingsOf(findings, report, rules)
