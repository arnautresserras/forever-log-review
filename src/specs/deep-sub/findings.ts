import { round1 } from '../../core/num.ts'
import { f1, mean, plural, range, sum } from '../../format.ts'
import { counted, findingsOf, sharedFindings } from '../shared-findings.ts'
import type { Finding, FindingDefs } from '../spec.ts'
import type { Pull, Report } from './report.ts'
import type { FindingRules, Rules, SpecRules } from './rules.ts'

export type FindingKind = keyof FindingRules

// The pull holding the extreme of a per-pull value, first one on ties.
function extreme(pulls: Pull[], of: (p: Pull) => number | undefined, pick: (a: number, b: number) => boolean) {
  let best: { pull: number; value: number } | undefined
  for (const p of pulls) {
    const v = of(p)
    if (v !== undefined && (!best || pick(v, best.value))) best = { pull: p.pull, value: v }
  }
  return best
}

const capPct = (p: Pull) => (p.boss_s > 0 ? (p.energy_capped_s / p.boss_s) * 100 : undefined)
const lowBleed = (p: Pull, r: FindingRules['bleed-uptime']) => {
  if (p.boss_s === 0) return undefined
  const ups = r.auras.map((a) => p.uptime_pct[a]).filter((u) => u !== undefined)
  return ups.length ? Math.min(...ups) : undefined
}
const meanLate = (p: Pull, spell: string) => {
  const late = p.lateness_s[spell] ?? []
  return late.length ? mean(late) : undefined
}

// Key order is the order findings, rows and articles are listed in.
export const findings: FindingDefs<Pull, SpecRules> = {
  'dm-wait': {
    check: (p, r) => {
      const held = p.death_mark_waits.map((w) => w.ready_4cp_s).filter((s) => s >= r.min_s)
      return held.length ? { count: held.length, value: Math.max(...held) } : undefined
    },
    evidence: (pulls, r) => {
      const held = pulls.flatMap((p) => p.death_mark_waits.filter((w) => w.ready_4cp_s >= r.min_s).map((w) => ({ p, w })))
      if (!held.length) return 'no waits'
      const top = held.reduce((a, b) => (b.w.ready_4cp_s > a.w.ready_4cp_s ? b : a))
      return `${plural(held.length, 'wait')}; longest ${f1(top.w.ready_4cp_s)} s (pull ${top.p.pull})`
    },
    trend: { of: (p, r) => p.death_mark_waits.filter((w) => w.ready_4cp_s >= r.min_s).length, unit: '' },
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
      if (p.boss_s === 0) return undefined
      const pct = round1((p.energy_capped_s / p.boss_s) * 100)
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
      if (p.boss_s === 0) return undefined
      const low = r.auras.map((a) => p.uptime_pct[a]).filter((u) => u !== undefined && u < r.min_pct)
      return low.length ? { count: low.length, value: Math.min(...low) } : undefined
    },
    evidence: (pulls, r) => {
      const low = extreme(pulls, (p) => lowBleed(p, r), (a, b) => a < b)
      if (!low) return '—'
      const p = pulls.find((x) => x.pull === low.pull) as Pull
      const aura = r.auras.find((a) => p.uptime_pct[a] === low.value)
      return `lowest ${f1(low.value)}% (${aura}, pull ${low.pull})`
    },
    trend: { of: lowBleed, unit: '%', better: 'up' },
  },
  'dm-wait-near': {
    check: (p, r) =>
      counted(p.death_mark_waits.filter((w) => w.ready_4cp_s >= r.min_s && w.ready_4cp_s < r.max_s).length),
    evidence: (pulls, r) => {
      const n = sum(pulls.map((p) => p.death_mark_waits.filter((w) => w.ready_4cp_s >= r.min_s && w.ready_4cp_s < r.max_s).length))
      return plural(n, 'wait')
    },
    trend: { of: (p, r) => p.death_mark_waits.filter((w) => w.ready_4cp_s >= r.min_s && w.ready_4cp_s < r.max_s).length, unit: '' },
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
