import { round1 } from '../../core/num.ts'
import type { Report } from '../../core/shared.ts'
import { f1, mean, plural, range, sum } from '../../format.ts'
import { counted, extreme, findingsOf, sharedFindings } from '../shared-findings.ts'
import type { Finding, FindingDefs } from '../spec.ts'
import type { DeathMarkWait } from './cp.ts'
import type { Pull } from './report.ts'
import { paidTime } from './score.ts'
import type { FindingRules, Rules, SpecRules } from './rules.ts'

export type FindingKind = keyof FindingRules

const capPct = (p: Pull) => (paidTime(p) > 0 ? (p.energy_capped_s / paidTime(p)) * 100 : undefined)
// Each bleed's uptime and how far it is under its own line.
const bleeds = (p: Pull, r: FindingRules['bleed-uptime']) =>
  p.boss_s === 0 ? [] : Object.entries(r.min_pct).flatMap(([aura, min]) => {
    const pct = p.uptime_pct[aura]
    return pct === undefined ? [] : [{ pull: p.pull, aura, pct, under: min - pct }]
  })
const worstBleed = (pulls: Pull[], r: FindingRules['bleed-uptime']) =>
  pulls.flatMap((p) => bleeds(p, r)).sort((a, b) => b.under - a.under).at(0)

// The one finding a wait raises, so that it never raises both.
export function waitKind(w: Pick<DeathMarkWait, 'ready_4cp_s' | 'ready_5cp_s'>, { findings }: SpecRules): 'dm-wait' | 'dm-wait-near' | undefined {
  if (w.ready_5cp_s !== null && w.ready_5cp_s >= findings['dm-wait'].min_s) return 'dm-wait'
  return w.ready_4cp_s >= findings['dm-wait-near'].min_s ? 'dm-wait-near' : undefined
}
const waitsOf = (p: Pull, kind: 'dm-wait' | 'dm-wait-near', { spec }: Rules) => p.death_mark_waits.filter((w) => waitKind(w, spec) === kind)
const meanLate = (p: Pull, spell: string) => {
  const late = p.lateness_s[spell] ?? []
  return late.length ? mean(late) : undefined
}

// Key order is the order findings, rows and articles are listed in.
export const findings: FindingDefs<Pull, SpecRules> = {
  'dm-wait': {
    check: (p, _, rules) => {
      const held = waitsOf(p, 'dm-wait', rules).map((w) => w.ready_5cp_s ?? 0)
      return held.length ? { count: held.length, value: Math.max(...held) } : undefined
    },
    evidence: (pulls, _, rules) => {
      const held = pulls.flatMap((p) => waitsOf(p, 'dm-wait', rules).map((w) => ({ p, s: w.ready_5cp_s ?? 0 })))
      if (!held.length) return 'no waits'
      const top = held.reduce((a, b) => (b.s > a.s ? b : a))
      return `${plural(held.length, 'wait')}; longest ${f1(top.s)} s (pull ${top.p.pull})`
    },
    trend: { of: (p, _, rules) => waitsOf(p, 'dm-wait', rules).length, unit: '' },
  },
  'rupture-while-dm-ready': {
    check: (p) => counted(p.death_mark_waits.filter((w) => w.rupture_while_ready).length),
    evidence: (pulls) => {
      const waits = pulls.flatMap((p) => p.death_mark_waits)
      return `${waits.filter((w) => w.rupture_while_ready).length} of ${plural(waits.length, 'wait')}`
    },
    trend: { of: (p) => p.death_mark_waits.filter((w) => w.rupture_while_ready).length, unit: '' },
  },
  'late-first-dm': {
    check: (p, r) => (p.first_death_mark_s > r.max_s ? { count: 1, value: p.first_death_mark_s } : undefined),
    evidence: (pulls) => {
      const best = extreme(pulls, (p) => p.first_death_mark_s, (a, b) => a < b)
      if (!best) return '—'
      return `${range(pulls.map((p) => p.first_death_mark_s))} s, best ${f1(best.value)} s (pull ${best.pull})`
    },
    trend: { of: (p) => p.first_death_mark_s, unit: ' s' },
  },
  'avoidable-death': sharedFindings['avoidable-death'],
  'avoidable-hits': sharedFindings['avoidable-hits'],
  'tank-hit-while-tank-alive': sharedFindings['tank-hit-while-tank-alive'],
  'deadly-drop-in-melee': {
    check: (p) => counted(p.deadly.drops.filter((d) => d.cause === 'in_melee').length),
    evidence: (pulls) => {
      const drops = pulls.flatMap((p) => p.deadly.drops)
      return `${drops.filter((d) => d.cause === 'in_melee').length} of ${plural(drops.length, 'drop')}`
    },
    trend: { of: (p) => p.deadly.drops.filter((d) => d.cause === 'in_melee').length, unit: '' },
  },
  'energy-capped': {
    check: (p, r) => {
      const raw = capPct(p)
      if (raw === undefined) return undefined
      const pct = round1(raw)
      return pct > r.max_pct ? { count: 1, value: pct } : undefined
    },
    evidence: (pulls) => {
      const worst = extreme(pulls, capPct, (a, b) => a > b)
      return worst ? `worst ${f1(worst.value)}% (pull ${worst.pull})` : '—'
    },
    trend: { of: capPct, unit: '%' },
  },
  'bleed-uptime': {
    check: (p, r) => {
      const low = bleeds(p, r).filter((b) => b.under > 0).map((b) => b.pct)
      return low.length ? { count: low.length, value: Math.min(...low) } : undefined
    },
    evidence: (pulls, r) => {
      const worst = worstBleed(pulls, r)
      return worst ? `worst ${f1(worst.pct)}% (${worst.aura}, pull ${worst.pull})` : '—'
    },
    trend: { of: (p, r) => worstBleed([p], r)?.pct, unit: '%', better: 'up' },
  },
  'dm-wait-near': {
    check: (p, _, rules) => counted(waitsOf(p, 'dm-wait-near', rules).length),
    evidence: (pulls, _, rules) => plural(sum(pulls.map((p) => waitsOf(p, 'dm-wait-near', rules).length)), 'wait'),
    trend: { of: (p, _, rules) => waitsOf(p, 'dm-wait-near', rules).length, unit: '' },
  },
  'wasted-cp': {
    check: (p) => {
      const wasted = round1(sum(Object.values(p.cp_wasted)))
      return wasted > 0 ? { count: 1, value: wasted } : undefined
    },
    evidence: (pulls) => {
      const by = new Map<string, number>()
      for (const p of pulls) for (const [s, n] of Object.entries(p.cp_wasted)) by.set(s, (by.get(s) ?? 0) + n)
      const total = sum([...by.values()])
      if (!total) return 'none'
      const parts = [...by].sort((a, b) => b[1] - a[1]).map(([s, n]) => `${s} ${Math.round(n)}`)
      return `${Math.round(total)} CP: ${parts.join(', ')}`
    },
    trend: { of: (p) => sum(Object.values(p.cp_wasted)), unit: ' CP' },
  },
  'shank-late': {
    check: (p, r) => {
      const late = p.lateness_s[r.spell] ?? []
      if (!late.length) return undefined
      const mean = round1(sum(late) / late.length)
      return mean > r.max_mean_s ? { count: 1, value: mean } : undefined
    },
    evidence: (pulls, r) => {
      const means = pulls.map((p) => meanLate(p, r.spell)).filter((m) => m !== undefined)
      return means.length ? `means ${range(means)} s per pull` : `no repeated ${r.spell} casts`
    },
    trend: { of: (p, r) => meanLate(p, r.spell), unit: ' s' },
  },
  'casts-vs-possible': sharedFindings['casts-vs-possible'],
  'low-rank': sharedFindings['low-rank'],
  'add-time': sharedFindings['add-time'],
}

export const buildFindings = (report: Report, rules: Rules): Finding[] => findingsOf(findings, report, rules)
