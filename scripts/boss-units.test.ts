import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { bossGuids, pullEvents } from '../src/core/pull.ts'
import { buildReport, type Report } from '../src/specs/deep-sub/report.ts'
import { buildTimelines, type Timeline } from '../src/specs/deep-sub/timeline.ts'
import { loadRules } from './rules.ts'

const rules = loadRules()

function review(name: string) {
  const parser = createParser()
  parser.push(readFileSync(`test-logs/${name}.txt`, 'utf8'))
  const facts = parser.finish()
  const guid = findPlayer(facts, 'Testrogue-Realm-EU')
  const report = buildReport(facts, guid, rules) as Report
  return { facts, pull: report.pulls[0], timeline: buildTimelines(facts, guid, rules)[0] as Timeline }
}

describe('boss units (plan 011 D1, D2)', () => {
  it('falls back to the most damaged creature when no unit has the encounter name', () => {
    const { facts, pull } = review('council')
    const events = pullEvents(facts, facts.encounters[0])
    expect([...bossGuids(events, ['Testcouncil'])]).toEqual(['Creature-0-1-3052-1-12-0000000004'])
    expect(pull.uptime_pct.Garrote).toBe(60)
    expect(pull.boss_dps_alive).toBe(13.3)
    expect(pull.raid_rank).toEqual({ rank: 2, of: 2 })
  })

  it('has no boss unit, and does not fail, when no creature took damage', () => {
    const { facts } = review('council')
    const events = pullEvents(facts, facts.encounters[0]).filter((e) => !e.kind.includes('DAMAGE'))
    expect(bossGuids(events, ['Testcouncil']).size).toBe(0)
  })

  it('counts a bleed on either boss once: the union of both intervals', () => {
    const { pull, timeline } = review('two-bosses')
    expect(pull.duration_s).toBe(40)
    // 1–15 s on Khalith and 10–25 s on Arrax: 24 s of 40, not 29.
    expect(pull.uptime_pct.Garrote).toBe(60)
    expect(timeline.auras.filter((a) => a.aura === 'Garrote')).toEqual([{ aura: 'Garrote', from: 1, to: 25 }])
  })

  it('ends the auras of a boss that dies while the other lives', () => {
    const { pull, timeline } = review('two-bosses')
    // Hemorrhage 6–28 s; it is never removed in the log.
    expect(pull.uptime_pct.Hemorrhage).toBe(55)
    // 5 stacks 3–28 s on Khalith, then the 1 on Arrax. The death is not a drop.
    expect(pull.deadly.pct_at_5).toBe(62.5)
    expect(pull.deadly.avg_stacks).toBe(3.4)
    expect(timeline.deadly.find((d) => d.t === 28)).toEqual({ t: 28, stacks: 1 })
  })

  it('reads the cause of a Deadly drop from the swings on that unit', () => {
    // The swings before it were all on Khalith; counting them would make the drop `in_melee`.
    expect(review('two-bosses').pull.deadly.drops).toEqual([{ at: 30, off_s: 2, cause: 'movement' }])
  })

  it('sums damage over the boss units', () => {
    expect(review('two-bosses').pull.boss_dps_alive).toBe(12.5)
  })
})
