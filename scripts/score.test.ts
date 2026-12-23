import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { round2 } from '../src/core/num.ts'
import type { Pull, Report } from '../src/specs/deep-sub/report.ts'
import type { Rules } from '../src/specs/deep-sub/rules.ts'
import type { ScoreItemRule } from '../src/specs/score.ts'
import { scoreItems, scorePull } from '../src/specs/deep-sub/score.ts'
import { loadRules } from './rules.ts'

const rules = loadRules()
const simPull = (): Pull =>
  (JSON.parse(readFileSync('test-logs/sim-deep-sub.oracle.json', 'utf8')) as Report).pulls[0]

const flat = (values: object) =>
  Object.entries(values).flatMap(([group, items]) =>
    Object.entries(items as Record<string, number>).map(([item, v]) => [group, item, v] as const),
  )
const itemRules = (r: Rules) =>
  Object.entries(r.spec.score.groups).flatMap(([group, g]) =>
    Object.entries(g.items as Record<string, ScoreItemRule>).map(([item, rule]) => [group, item, rule] as const),
  )

// Rules whose every item gets `edit(rule, sim value)` applied.
function edited(edit: (rule: ScoreItemRule, value: number, item: string) => void): Rules {
  const r = structuredClone(rules)
  const values = scoreItems(simPull()) as unknown as Record<string, Record<string, number>>
  for (const [group, item, rule] of itemRules(r)) edit(rule, values[group][item], item)
  return r
}

describe('scorePull', () => {
  it('a pull equal to every baseline scores 100', () => {
    const r = edited((rule, v) => { rule.baseline = v })
    expect(scorePull(simPull(), r).score).toBe(100)
  })

  it('a pull at every zero scores 0', () => {
    const r = edited((rule, v) => { rule.zero = v; rule.baseline = v + 1 })
    const s = scorePull(simPull(), r)
    expect(s.score).toBe(0)
    expect(s.groups.flatMap((g) => g.items).every((i) => i.points === 0)).toBe(true)
  })

  it('halfway on one item earns half of that item\'s points', () => {
    const r = edited((rule, v, item) => {
      rule.baseline = item === 'rupture_uptime' ? v + 10 : v
      if (item === 'rupture_uptime') rule.zero = v - 10
    })
    const s = scorePull(simPull(), r)
    const item = s.groups.find((g) => g.group === 'uptimes')?.items.find((i) => i.item === 'rupture_uptime')
    expect(item?.of).toBe(5)
    expect(item?.points).toBeCloseTo(2.5)
    expect(s.groups.reduce((a, g) => a + g.points, 0)).toBeCloseTo(97.5)
  })

  it('a pull below min_alive_s scores null', () => {
    const p = simPull()
    p.alive_s = p.boss_s = rules.spec.score.min_alive_s - 1
    expect(scorePull(p, rules)).toEqual({ score: null, groups: [] })
  })

  it('a lower-is-better item beyond its zero earns 0, not a negative', () => {
    const p = simPull()
    const { zero } = rules.spec.score.groups.dm_timing.items.first_death_mark_s
    p.first_death_mark_s = zero + 10
    const item = scorePull(p, rules).groups.find((g) => g.group === 'dm_timing')?.items
      .find((i) => i.item === 'first_death_mark_s')
    expect(item?.points).toBe(0)
  })

  // The points each log scored before boss time existed (plan 011 T04).
  it.each([
    ['night-a', [0, 4.8828, 22.2253, 25]],
    ['sim-deep-sub', [25, 24.9783, 24.9978, 24.9839]],
  ])('%s, with no add time, scores as it did on alive time', (name, points) => {
    const r = structuredClone(rules)
    r.spec.score.min_alive_s = 10
    const { pulls } = JSON.parse(readFileSync(`test-logs/${name}.oracle.json`, 'utf8')) as Report
    for (const p of pulls) {
      const { groups } = scorePull(p, r)
      groups.forEach((g, i) => expect(g.points).toBeCloseTo(points[i], 3))
    }
  })

  it('rates count boss time, wasted CP counts alive time', () => {
    const p = simPull()
    const before = scoreItems(p)
    const after = scoreItems({ ...p, boss_s: p.boss_s / 2, energy_capped_s: 10, cp_wasted: { Shank: 3 } })
    expect(after.dm_timing.held_4cp_per_min).toBeCloseTo(before.dm_timing.held_4cp_per_min * 2)
    expect(after.waste.energy_capped_pct).toBeCloseTo((10 / (p.boss_s / 2)) * 100)
    expect(after.waste.cp_wasted_per_min).toBeCloseTo(3 / (p.alive_s / 60))
  })

  it('a Crippling pull leaves Deadly out and shares its points (plan 011 D6)', () => {
    const r = structuredClone(rules)
    r.spec.score.min_alive_s = 10
    const [p] = (JSON.parse(readFileSync('test-logs/add-swap.oracle.json', 'utf8')) as Report).pulls
    expect(p.crippling_only).toBe(true)
    const uptimes = scorePull(p, r).groups[0]
    expect(uptimes.of).toBe(25)
    expect(uptimes.items.map((i) => [i.item, i.of, i.skipped])).toEqual([
      ['garrote_uptime', 6.25, undefined], ['rupture_uptime', 6.25, undefined], ['hemorrhage_uptime', 6.25, undefined],
      ['death_mark_uptime', 6.25, undefined], ['deadly_at_5', 0, true],
    ])
    expect(uptimes.points).toBeCloseTo(uptimes.items.reduce((a, i) => a + i.points, 0))
  })

  it('without Crippling, a pull with no Deadly still loses its points', () => {
    const p = { ...simPull(), deadly: { avg_stacks: 0, pct_at_5: 0, drops: [] } }
    const item = (q: Pull) => scorePull(q, rules).groups[0].items.find((i) => i.item === 'deadly_at_5')
    expect(item(p)).toMatchObject({ points: 0, of: 5 })
    expect(item(p)).not.toHaveProperty('skipped')
    expect(item({ ...p, crippling_only: true })).toMatchObject({ points: 0, of: 0, skipped: true })
  })

  it('groups are 25 points each, in the rules\' order', () => {
    const s = scorePull(simPull(), rules)
    expect(s.groups.map((g) => [g.group, g.of])).toEqual([
      ['uptimes', 25], ['cooldowns', 25], ['dm_timing', 25], ['waste', 25],
    ])
  })
})

describe('the score rules', () => {
  it('drift: every baseline equals the sim log\'s value, rounded as stored', () => {
    const expected = Object.fromEntries(
      Object.entries(scoreItems(simPull())).map(([group, items]) => [
        group,
        Object.fromEntries(Object.entries(items as Record<string, number>).map(([item, v]) => [item, round2(v)])),
      ]),
    )
    const stored = Object.fromEntries(
      Object.entries(rules.spec.score.groups).map(([group, g]) => [
        group,
        Object.fromEntries(Object.entries(g.items as Record<string, ScoreItemRule>).map(([item, r]) => [item, r.baseline])),
      ]),
    )
    expect(stored, `rules.json score baselines should be:\n${JSON.stringify(expected, null, 1)}`).toEqual(expected)
  })

  it('every item has baseline !== zero', () => {
    expect(itemRules(rules).filter(([, , r]) => r.baseline === r.zero).map(([, item]) => item)).toEqual([])
  })

  it('every item in the rules has a value', () => {
    expect(flat(scoreItems(simPull())).map(([g, i]) => `${g}.${i}`))
      .toEqual(itemRules(rules).map(([g, i]) => `${g}.${i}`))
  })
})
