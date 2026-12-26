import { round1 } from '../../core/num.ts'
import { f1, plural, sum } from '../../format.ts'
import { counted, extreme, findingsOf, sharedFindings } from '../shared-findings.ts'
import type { Finding, FindingDef, FindingDefs, FindingRule } from '../spec.ts'
import type { OwnPull, Report } from './report.ts'
import type { FindingRules, Rules, SpecRules } from './rules.ts'

export type FindingKind = keyof FindingRules

type Seconds = (p: OwnPull, rules: Rules) => number

export const perMin = (p: OwnPull, seconds: number) => seconds / (p.boss_s / 60)
export const autoShotGapS = (p: OwnPull) => sum(p.auto_shot_gaps.map((g) => g.gap_s))

// Serpent Sting's uptime with the time down that the mana did not cover left out of the pull's time (plan 014 D11).
// Undefined on a pull with no such time.
export function judgedStingPct(p: OwnPull): number | undefined {
  const up = p.boss_s - p.sting.down_s
  const judged = up + p.sting.down_affordable_s
  return p.boss_s > 0 && judged > 0 ? round1((up / judged) * 100) : undefined
}

// Seconds per boss minute. A pull with no boss time has no rate.
const rateOf = (seconds: Seconds) => (p: OwnPull, rules: Rules) => (p.boss_s > 0 ? round1(perMin(p, seconds(p, rules))) : undefined)

export const aimedIdlePerMin = rateOf((p, { spec }) => p.aimed_idle_s[spec.aimed_shot.top_mana])
export const petIdlePerMin = rateOf((p) => sum(p.pet.idle_gaps.map((g) => g.gap_s)))

// At the rule's limit or over.
const rateFinding = (rate: ReturnType<typeof rateOf>): FindingDef<OwnPull, FindingRule & { min_s_per_min: number }, SpecRules> => {
  return {
    check: (p, r, rules) => {
      const s = rate(p, rules)
      return s !== undefined && s >= r.min_s_per_min ? { count: 1, value: s } : undefined
    },
    evidence: (pulls, _r, rules) => {
      const worst = extreme(pulls, (p) => rate(p, rules), (a, b) => a > b)
      return worst ? `worst ${f1(worst.value)} s per minute (pull ${worst.pull})` : '—'
    },
    trend: { of: (p, _r, rules) => rate(p, rules), unit: ' s/min' },
  }
}

// Stretches of at least the rule's `min_s`.
const longFinding = (word: string, stretches: (p: OwnPull, rules: Rules) => number[]): FindingDef<OwnPull, FindingRule & { min_s: number }, SpecRules> => {
  const long = (p: OwnPull, min: number, rules: Rules) => (p.boss_s > 0 ? stretches(p, rules).filter((s) => s >= min) : [])
  return {
    check: (p, r, rules) => {
      const over = long(p, r.min_s, rules)
      return over.length ? { count: over.length, value: Math.max(...over) } : undefined
    },
    evidence: (pulls, r, rules) => {
      const over = pulls.map((p) => ({ pull: p.pull, long: long(p, r.min_s, rules) })).filter((o) => o.long.length)
      if (!over.length) return `no long ${word}s`
      const top = over.map((o) => ({ pull: o.pull, s: Math.max(...o.long) })).reduce((a, b) => (b.s > a.s ? b : a))
      return `${plural(sum(over.map((o) => o.long.length)), word)}; longest ${f1(top.s)} s (pull ${top.pull})`
    },
    trend: { of: (p, r, rules) => long(p, r.min_s, rules).length, unit: '' },
  }
}

// Summon Hawk and Arcane Shot share one cooldown, so their casts add up over one possible count (plan 014 D4).
export const hawkSlotCasts = (p: OwnPull, { spec }: Rules) => ({
  casts: sum(spec.hawk_slot.map((s) => p.casts_on_boss[s])),
  possible: p.possible[spec.hawk_slot[0]],
})

// Key order is the order findings, rows and articles are listed in.
export const findings: FindingDefs<OwnPull, SpecRules> = {
  'sting-uptime': {
    check: (p, r) => {
      const pct = judgedStingPct(p)
      return pct !== undefined && pct < r.min_pct ? { count: 1, value: pct } : undefined
    },
    evidence: (pulls) => {
      const low = extreme(pulls, judgedStingPct, (a, b) => a < b)
      return low ? `lowest ${f1(low.value)}% (pull ${low.pull})` : '—'
    },
    trend: { of: judgedStingPct, unit: '%', better: 'up' },
  },
  'cooldown-held': longFinding('hold', (p, { spec }) => spec.held_cooldowns.flatMap((s) => p.cooldown_holds[s].map((h) => h.affordable_s))),
  'pet-death': {
    check: (p) => counted(p.pet.deaths.length),
    evidence: (pulls) => {
      const n = sum(pulls.map((p) => p.pet.deaths.length))
      return n ? plural(n, 'death') : 'none'
    },
    trend: { of: (p) => p.pet.deaths.length, unit: '' },
  },
  'auto-shot-gaps': rateFinding(rateOf(autoShotGapS)),
  'hawk-idle': rateFinding(rateOf((p) => p.hawk_idle_s)),
  'aimed-idle': rateFinding(aimedIdlePerMin),
  'pet-idle': longFinding('gap', (p) => p.pet.idle_gaps.map((g) => g.gap_s)),
  'aimed-mana': {
    check: (p) => (p.aimed.top ? { count: p.aimed.top, value: p.aimed.top_mana } : undefined),
    evidence: (pulls) => {
      const casts = sum(pulls.map((p) => p.aimed.top))
      return casts ? `${sum(pulls.map((p) => p.aimed.top_mana))} mana on ${plural(casts, 'cast')}` : 'none'
    },
    trend: { of: (p) => p.aimed.top_mana, unit: ' mana' },
  },
  'avoidable-death': sharedFindings['avoidable-death'],
  'avoidable-hits': sharedFindings['avoidable-hits'],
  'tank-hit-while-tank-alive': sharedFindings['tank-hit-while-tank-alive'],
  'casts-vs-possible': {
    check: (p) => (p.boss_s > 0 ? { count: 1 } : undefined),
    evidence: (pulls, _r, rules) => {
      const slots = pulls.filter((p) => p.boss_s > 0).map((p) => hawkSlotCasts(p, rules))
      return `${sum(slots.map((s) => s.casts))} of ≤${sum(slots.map((s) => s.possible))}`
    },
    trend: {
      of: (p, _r, rules) => {
        const { casts, possible } = hawkSlotCasts(p, rules)
        return p.boss_s > 0 && possible ? (casts / possible) * 100 : undefined
      },
      unit: '%',
      better: 'up',
    },
  },
  'low-rank': sharedFindings['low-rank'],
  'add-time': sharedFindings['add-time'],
}

export const buildFindings = (report: Report, rules: Rules): Finding[] => findingsOf(findings, report, rules)
