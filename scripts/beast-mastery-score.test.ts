import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { round1 } from '../src/core/num.ts'
import type { Report } from '../src/core/shared.ts'
import type { OwnPull } from '../src/specs/beast-mastery/report.ts'
import { scoreItems, scorePull } from '../src/specs/beast-mastery/score.ts'
import { loadBeastMasteryRules } from './rules.ts'

const rules = loadBeastMasteryRules()
const simPull = (): OwnPull =>
  (JSON.parse(readFileSync('test-logs/beast-mastery/sim-beast-mastery.oracle.json', 'utf8')) as Report<OwnPull>).pulls[0]
const groupsOf = (p: OwnPull) => Object.fromEntries(scorePull(p, rules).groups.map((g) => [g.group, g]))
const pointsOf = (p: OwnPull) => scorePull(p, rules).groups.flatMap((g) => g.items.map((i) => i.points))

describe('the Beast Mastery score', () => {
  it('the sim scores 100, in four groups of 25', () => {
    const s = scorePull(simPull(), rules)
    expect(s.score).toBe(100)
    expect(s.groups.map((g) => [g.group, g.of])).toEqual([
      ['auto_shot', 25], ['serpent_sting', 25], ['cooldowns', 25], ['hawk_slot', 25],
    ])
  })

  it('drift: every baseline equals the sim log\'s value, rounded as stored', () => {
    const values = scoreItems(simPull()) as unknown as Record<string, Record<string, number>>
    const groups = rules.spec.score.groups as unknown as Record<string, { items: Record<string, { baseline: number }> }>
    const items = (of: (group: string, item: string) => number) =>
      Object.entries(groups).flatMap(([g, { items }]) => Object.keys(items).map((i) => [g, i, of(g, i)]))
    expect(items((g, i) => groups[g].items[i].baseline)).toEqual(items((g, i) => round1(values[g][i])))
  })

  it('a pull with no Auto Shot loses that group only', () => {
    const p = simPull()
    p.auto_shot_gaps = [{ from_s: 0, gap_s: p.boss_s }]
    expect(groupsOf(p).auto_shot).toMatchObject({ points: 0, of: 25 })
    expect(scorePull(p, rules).score).toBe(75)
  })

  it('with neither cooldown ready, the other groups share its points', () => {
    const p = { ...simPull(), cooldown_holds: { 'Bestial Wrath': [], 'Rapid Fire': [] } }
    const { cooldowns, ...others } = groupsOf(p)
    expect(cooldowns).toMatchObject({ points: 0, of: 0, items: [{ skipped: true }, { skipped: true }] })
    for (const g of Object.values(others)) expect(g.of).toBeCloseTo(100 / 3)
    expect(scorePull(p, rules).score).toBe(100)
  })

  it('with one cooldown never ready, the other takes the whole group', () => {
    const p = simPull()
    p.cooldown_holds['Rapid Fire'] = []
    expect(groupsOf(p).cooldowns).toMatchObject({ of: 25, items: [{ of: 25 }, { of: 0, skipped: true }] })
  })

  it('with no mana sample, nothing is affordable and the score holds', () => {
    const p = simPull()
    p.sting = { down_s: p.boss_s, down_affordable_s: 0 }
    p.hawk_idle_s = 0
    for (const h of Object.values(p.cooldown_holds).flat()) h.affordable_s = 0
    expect(groupsOf(p).serpent_sting).toMatchObject({ points: 0, of: 0, items: [{ skipped: true }] })
    expect(scorePull(p, rules).score).toBe(100)
    expect(pointsOf(p).filter(Number.isNaN)).toEqual([])
  })

  it('with no pet, the score is the same', () => {
    const p = simPull()
    p.pet = { damage_pct: 0, hawk_damage_pct: 0, dps_alive: p.boss_dps_alive, deaths: [], idle_gaps: [] }
    expect(scorePull(p, rules).score).toBe(100)
  })

  it.each([59, 0])('%d s on the boss has no score', (boss_s) => {
    expect(scorePull({ ...simPull(), boss_s }, rules)).toEqual({ score: null, groups: [] })
  })

  it('60 s on the boss has one', () => {
    const { score } = scorePull({ ...simPull(), boss_s: 60 }, rules)
    expect(score).toBeGreaterThanOrEqual(0)
    expect(score).toBeLessThanOrEqual(100)
  })
})
