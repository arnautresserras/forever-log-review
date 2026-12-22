import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { inWindow, without } from '../src/core/pull.ts'
import { buildReport } from '../src/specs/deep-sub/report.ts'
import { buildTimelines, readyWindows } from '../src/specs/deep-sub/timeline.ts'
import { timelineView } from '../src/timeline.ts'
import { loadRules } from './rules.ts'

const rules = loadRules()

function review(name: string) {
  const parser = createParser()
  parser.push(readFileSync(`test-logs/${name}.txt`, 'utf8'))
  const facts = parser.finish()
  const guid = findPlayer(facts, 'Testrogue-Realm-EU')
  return { pull: buildReport(facts, guid, rules).pulls[0], timeline: buildTimelines(facts, guid, rules)[0] }
}

describe('boss time (plan 011 D3, D4)', () => {
  const { pull, timeline } = review('add-swap')

  it('runs add time from the first hit on a listed add to the next one on the boss', () => {
    expect(pull.add_segments).toEqual([[16, 22], [34, 40]])
    expect(pull.add_units).toEqual(['Fire Totem', 'Wind Totem'])
    expect([pull.alive_s, pull.boss_s]).toEqual([40, 28])
  })

  it('leaves add time out of uptimes, possible casts and energy capping', () => {
    // Garrote is on the boss 1–38 s, 27 s of it on boss time: 1–16, 22–34.
    expect(pull.uptime_pct.Garrote).toBe(96.4)
    expect(pull.possible).toEqual({ 'Death Mark': 3, Shank: 3, 'Ghostly Strike': 2 })
    expect(pull.casts.Shank).toBe(2)
    expect(pull.casts_on_boss).toEqual({ 'Death Mark': 2, Shank: 1, 'Ghostly Strike': 0 })
    // Capped 15–22 s; only 15–16 s of it is on the boss.
    expect(pull.energy_capped_s).toBe(1)
  })

  it('counts a Death Mark wait on boss time only', () => {
    expect(pull.death_mark_waits).toEqual([
      { wait_s: 6, cp_when_ready: 5, rupture_while_ready: false, casts_while_ready: ['Shank'], ready_4cp_s: 6 },
    ])
    const [w] = readyWindows(timeline, rules.spec)
    expect([w.ready, w.cast, w.wait]).toEqual([14, 26, 6])
    expect(w.held).toEqual([[14, 16], [22, 26]])
  })

  it('clips the capped spans the timeline draws', () => {
    expect(timelineView(pull, timeline, rules).capped.map((s) => [s.from, s.to])).toEqual([[15, 16]])
  })

  it('flags a pull with Crippling Poison and no Deadly Poison on the boss', () => {
    expect(pull.crippling_only).toBe(true)
    expect(review('two-bosses').pull.crippling_only).toBe(false)
  })

  it('has no add time without a listed add', () => {
    const { pull: p, timeline: tl } = review('two-bosses')
    expect([p.boss_s, p.add_segments, p.add_units, tl.adds]).toEqual([p.alive_s, [], [], []])
  })

  it('cuts windows out of segments, half-open', () => {
    expect(without([[0, 10], [20, 30]], [[5, 22], [28, 40]])).toEqual([[0, 5], [22, 28]])
    expect([inWindow([[5, 8]], 5), inWindow([[5, 8]], 8)]).toEqual([true, false])
  })
})
