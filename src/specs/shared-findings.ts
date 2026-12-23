// The finding kinds any spec can list, each with its check and its summary view.
import { ownReport } from '../core/build.ts'
import { encounterRules, tagOf, type Rules } from '../core/rules.ts'
import { round1 } from '../core/num.ts'
import type { Report, SharedPull } from '../core/shared.ts'
import { f1, plural, sum } from '../format.ts'
import type { BaseRules, Finding, FindingDef, FindingDefs, FindingRule, Hit } from './spec.ts'

// A type, not an interface, so it can stand for the string-keyed `findings` of BaseRules.
export type SharedFindingRules = {
  'avoidable-death': FindingRule
  // Hits above the raid median, in one pull, from which an ability counts (plan 011 D10).
  'avoidable-hits': FindingRule & { over_median: number }
  'tank-hit-while-tank-alive': FindingRule
  'casts-vs-possible': FindingRule & { spell: string }
  'low-rank': FindingRule
  'add-time': FindingRule
}

export const counted = (count: number): Hit => (count > 0 ? { count } : undefined)

// The pull holding the extreme of a per-pull value, first one on ties.
export function extreme<P extends SharedPull>(pulls: P[], of: (p: P) => number | undefined, pick: (a: number, b: number) => boolean) {
  let best: { pull: number; value: number } | undefined
  for (const p of pulls) {
    const v = of(p)
    if (v !== undefined && (!best || pick(v, best.value))) best = { pull: p.pull, value: v }
  }
  return best
}

export interface LowRank { spell: string; id: number; count: number; top: number[] }

// Casts of a spell listed in `top_rank` at an ID not listed for it. Empty for a pull stored before
// schema 3 (`cast_ids` null); the caller tells that apart from a clean pull (plan 008 D8).
export function lowRankCasts(p: SharedPull, rules: Rules<BaseRules>): LowRank[] {
  const top = rules.spec.top_rank
  return Object.entries(p.cast_ids ?? {}).flatMap(([spell, ids]) =>
    spell in top
      ? Object.entries(ids)
          .filter(([id]) => !top[spell].includes(Number(id)))
          .map(([id, count]) => ({ spell, id: Number(id), count, top: top[spell] }))
      : [],
  )
}

export interface ExcessHits { ability: string; me: number; median: number; over: number }

// The avoidable abilities that hit the player well above the raid median, worst first (plan 011 D10).
export function excessHits(p: SharedPull, rule: SharedFindingRules['avoidable-hits']): ExcessHits[] {
  return Object.entries(p.avoidable_hits)
    .map(([ability, h]) => ({ ability, me: h.me, median: h.raid_median, over: h.me - h.raid_median }))
    .filter((h) => h.over >= rule.over_median)
    .sort((a, b) => b.over - a.over)
}

const addTime = (p: SharedPull) => p.alive_s - p.boss_s
const avoidableAbility = (p: SharedPull, rules: Rules) => {
  const enc = encounterRules(rules, p.encounter_id, p.encounter)
  return (d: SharedPull['deaths'][number]) => d.recap.findLast((h) => tagOf(enc, h.spell_id, h.ability) === 'avoidable')?.ability
}
const mostOften = (names: string[]) => {
  const counts = new Map<string, number>()
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1])
}

export const sharedFindings: { [K in keyof SharedFindingRules]: FindingDef<SharedPull, SharedFindingRules[K], BaseRules> } = {
  'avoidable-death': {
    // A `tank` ability never counts here: tank hits are their own finding (plan 004 D6).
    check: (p, _r, rules) => {
      const enc = encounterRules(rules, p.encounter_id, p.encounter)
      return counted(p.deaths.filter((d) => d.recap.some((h) => tagOf(enc, h.spell_id, h.ability) === 'avoidable')).length)
    },
    evidence: (pulls, _r, rules) => {
      const deaths = pulls.flatMap((p) => p.deaths.map(avoidableAbility(p, rules)))
      const avoidable = deaths.filter((a) => a !== undefined)
      const top = mostOften(avoidable)[0]
      return `${avoidable.length} of ${plural(deaths.length, 'death')}${top ? `; most often ${top[0]}` : ''}`
    },
    trend: { of: (p, _r, rules) => p.deaths.filter((d) => avoidableAbility(p, rules)(d) !== undefined).length, unit: '' },
  },
  'avoidable-hits': {
    check: (p, r) => {
      const over = excessHits(p, r)
      return over.length ? { count: over.length, value: over[0].over } : undefined
    },
    evidence: (pulls, r) => {
      const over = pulls.flatMap((p) => excessHits(p, r).map((h) => ({ ...h, pull: p.pull })))
      if (!over.length) return 'none'
      const top = over.reduce((a, b) => (b.over > a.over ? b : a))
      return `${top.ability} ${top.me} (median ${top.median}, pull ${top.pull})`
    },
    trend: { of: (p, r) => sum(excessHits(p, r).map((h) => h.over)), unit: '' },
  },
  'tank-hit-while-tank-alive': {
    // Null means no tank could be identified, which counts as a tank being up (plan 004 D6).
    check: (p) => counted(p.tank_hits.filter((h) => h.tank_alive !== false).length),
    evidence: (pulls) => {
      const hits = pulls.flatMap((p) => p.tank_hits.filter((h) => h.tank_alive !== false).map((h) => h.ability))
      if (!hits.length) return 'no hits'
      return `${plural(hits.length, 'hit')}: ${mostOften(hits).map(([a, n]) => `${a} ${n}`).join(', ')}`
    },
    trend: { of: (p) => p.tank_hits.filter((h) => h.tank_alive !== false).length, unit: '' },
  },
  'low-rank': {
    check: (p, _r, rules) => counted(sum(lowRankCasts(p, rules).map((l) => l.count))),
    evidence: (pulls, _r, rules) => {
      const known = pulls.filter((p) => p.cast_ids !== null)
      if (!known.length) return 'spell IDs not stored'
      const low = known.flatMap((p) => lowRankCasts(p, rules))
      if (!low.length) return 'all at top rank'
      const by = new Map<string, number>()
      for (const l of low) by.set(l.spell, (by.get(l.spell) ?? 0) + l.count)
      return `${plural(sum([...by.values()]), 'cast')}: ${[...by].sort((a, b) => b[1] - a[1]).map(([s, n]) => `${s} ${n}`).join(', ')}`
    },
    trend: { of: (p, _r, rules) => (p.cast_ids === null ? undefined : sum(lowRankCasts(p, rules).map((l) => l.count))), unit: '' },
  },
  'casts-vs-possible': {
    check: (p) => (p.boss_s > 0 ? { count: 1 } : undefined),
    evidence: (pulls, r) => {
      const onBoss = pulls.filter((p) => p.boss_s > 0)
      const casts = sum(onBoss.map((p) => p.casts_on_boss[r.spell]))
      const possible = sum(onBoss.map((p) => p.possible[r.spell] ?? 0))
      return `${casts} of ≤${possible}`
    },
    trend: {
      of: (p, r) => (p.boss_s > 0 && p.possible[r.spell] ? (p.casts_on_boss[r.spell] / p.possible[r.spell]) * 100 : undefined),
      unit: '%',
      better: 'up',
    },
  },
  'add-time': {
    // The cost of a team call stays visible, never a mistake (plan 011 D5).
    check: (p) => (p.add_segments.length ? { count: p.add_segments.length, value: round1(p.alive_s - p.boss_s) } : undefined),
    evidence: (pulls) => {
      const s = sum(pulls.map(addTime))
      return s > 0 ? `${f1(s)} s in ${plural(pulls.filter((p) => p.add_segments.length).length, 'pull')}` : 'none'
    },
    trend: { of: addTime, unit: ' s' },
  },
}

// The findings of every pull in the spec's own build, in pull order. Kinds and their order come from `defs`, tiers and
// thresholds from the rules.
export function findingsOf<P extends SharedPull, S extends BaseRules>(defs: FindingDefs<P, S>, report: Report<P | SharedPull>, rules: Rules<S>): Finding[] {
  const kinds = Object.keys(defs) as (keyof S['findings'] & string)[]
  const findings = rules.spec.findings as S['findings']
  return ownReport<P>(report, rules.spec).pulls.flatMap((p) =>
    kinds.flatMap((kind) => {
      const rule = findings[kind]
      const hit = defs[kind].check(p, rule, rules)
      return hit ? [{ kind, tier: rule.tier, pull: p.pull, ...hit }] : []
    }),
  )
}
