import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { round2 } from '../src/core/num.ts'
import type { Report } from '../src/core/shared.ts'
import type { OwnPull } from '../src/specs/enhancement/report.ts'
import { scoreItems, scorePull } from '../src/specs/enhancement/score.ts'
import { loadEnhancementRules } from './rules.ts'

const rules = loadEnhancementRules()
const simPull = (): OwnPull =>
  (JSON.parse(readFileSync('test-logs/enhancement/sim-enhancement.oracle.json', 'utf8')) as Report<OwnPull>).pulls[0]
const groupsOf = (p: OwnPull) => Object.fromEntries(scorePull(p, rules).groups.map((g) => [g.group, g]))

describe('the Enhancement score', () => {
  it('the sim scores 100, in four groups of 25', () => {
    const s = scorePull(simPull(), rules)
    expect(s.score).toBe(100)
    expect(s.groups.map((g) => [g.group, g.of])).toEqual([
      ['stormstrike', 25], ['maelstrom', 25], ['flame_shock', 25], ['shocks', 25],
    ])
  })

  it('drift: every baseline equals the sim log\'s value, rounded as stored', () => {
    const items = (of: (group: string, item: string) => number) =>
      Object.entries(rules.spec.score.groups).flatMap(([g, { items }]) => Object.keys(items).map((i) => [g, i, of(g, i)]))
    const values = scoreItems(simPull(), rules) as unknown as Record<string, Record<string, number>>
    const groups = rules.spec.score.groups as unknown as Record<string, { items: Record<string, { baseline: number }> }>
    expect(items((g, i) => groups[g].items[i].baseline)).toEqual(items((g, i) => round2(values[g][i])))
  })

  it('a pull with no Stormstrike loses that group only', () => {
    const p = simPull()
    p.casts_on_boss.Stormstrike = 0
    p.stormstrike_holds = []
    expect(groupsOf(p).stormstrike).toMatchObject({ points: 0, of: 25 })
    expect(scorePull(p, rules).score).toBe(75)
  })

  it('with no Maelstrom hold, the other groups share its points', () => {
    const p = { ...simPull(), maelstrom_holds: [] }
    const { maelstrom, ...others } = groupsOf(p)
    expect(maelstrom).toMatchObject({ points: 0, of: 0, items: [{ points: 0, of: 0, skipped: true }] })
    for (const g of Object.values(others)) expect(g.of).toBeCloseTo(100 / 3)
    expect(scorePull(p, rules).score).toBe(100)
    p.uptime_pct['Flame Shock'] = 0
    // 66, not 67: the sim's Stormstrike use is a hair under its rounded baseline.
    expect(scorePull(p, rules).score).toBe(66)
  })

  it.each([59, 0])('%d s on the boss has no score', (boss_s) => {
    expect(scorePull({ ...simPull(), boss_s }, rules)).toEqual({ score: null, groups: [] })
  })

  it('60 s on the boss has one', () => {
    expect(scorePull({ ...simPull(), boss_s: 60 }, rules).score).not.toBeNull()
  })
})
