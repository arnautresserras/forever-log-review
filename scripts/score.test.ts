import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { round2 } from '../src/specs/deep-sub/num.ts'
import type { Pull, Report } from '../src/specs/deep-sub/report.ts'
import type { Rules, ScoreItemRule } from '../src/specs/deep-sub/rules.ts'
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
    p.alive_s = rules.spec.score.min_alive_s - 1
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
