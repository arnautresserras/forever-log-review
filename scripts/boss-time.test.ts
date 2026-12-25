import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { inWindow, without } from '../src/core/pull.ts'
import { buildReport, type Report } from '../src/specs/deep-sub/report.ts'
import { buildTimelines, readyWindows, type Timeline } from '../src/specs/deep-sub/timeline.ts'
import { buildCard } from '../src/card.ts'
import { buildFindings } from '../src/specs/deep-sub/findings.ts'
import { buildSummary } from '../src/summary.ts'
import { timelineView } from '../src/timeline.ts'
import { loadRules, loadSpec } from './rules.ts'

const rules = loadRules()
const spec = loadSpec(rules)

function review(name: string) {
  const parser = createParser()
  parser.push(readFileSync(`test-logs/${name}.txt`, 'utf8'))
  const facts = parser.finish()
  const guid = findPlayer(facts, 'Testrogue-Realm-EU')
  const report = buildReport(facts, guid, rules) as Report
  return { report, pull: report.pulls[0], timeline: buildTimelines(facts, guid, rules)[0] as Timeline }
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
      { wait_s: 6, cp_when_ready: 5, rupture_while_ready: false, casts_while_ready: ['Shank'], ready_4cp_s: 6, ready_5cp_s: 6 },
    ])
    const [w] = readyWindows(timeline, rules.spec)
    expect([w.ready, w.cast, w.wait]).toEqual([14, 26, 6])
    expect(w.held).toEqual([[14, 16], [22, 26]])
  })

  it('clips the capped spans the timeline draws', () => {
    expect(timelineView(pull, timeline, spec).charts[1].spans.map((s) => [s.from, s.to])).toEqual([[15, 16]])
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

describe('add time on screen (plan 011 D5)', () => {
  const { report, pull, timeline } = review('add-swap')
  const findings = buildFindings(report, rules)
  const card = buildCard({ report, findings, spec, pull: 1, timelines: [timeline] })!
  const article = (kind: string) => card.articles.find((a) => a.kind === kind)

  it('names the adds and the seconds on the card', () => {
    expect(article('add-time')).toMatchObject({
      tier: 'INFO',
      title: '12.0 s on adds',
      body: [['Fire Totem, Wind Totem. Left out of uptimes, Death Mark holds, possible casts, energy capping and the score.']],
    })
  })

  it('has no add-time finding on a pull without adds', () => {
    expect(buildFindings(review('night-a').report, rules).filter((f) => f.kind === 'add-time')).toEqual([])
  })

  it('counts casts on the boss against possible casts', () => {
    expect(article('casts-vs-possible')!.body).toEqual([
      [{ spell: 'Death Mark' }, ' 2/≤3', ' · ', { spell: 'Shank' }, ' 1/≤3', ' · ', { spell: 'Ghostly Strike' }, ' 0/≤2'],
    ])
    expect(card.kpis.find((k) => k.label === 'Death Mark casts')).toMatchObject({ value: '2', of: ' / ≤3' })
  })

  it('says energy was capped of the time on the boss', () => {
    const r = structuredClone(report)
    r.pulls[0].energy_capped_s = 7
    const c = buildCard({ report: r, findings: buildFindings(r, rules), spec, pull: 1 })!
    expect(c.articles.find((a) => a.kind === 'energy-capped')).toMatchObject({
      title: 'Energy capped 25.0% of the time on the boss',
      body: [['7.0 s capped of 28.0 s on the boss.']],
    })
  })

  it('sums add time in the night summary', () => {
    const s = buildSummary({ report, findings, unclassified: [], spec, source: () => undefined })
    const row = s.sections[0].tables.flatMap((t) => t.rows).find((r) => r.kind === 'add-time')
    expect(row).toMatchObject({ label: 'Time on adds', fired: 1, evidence: '12.0 s in 1 pull' })
  })

  it('gives the timeline a span per add window, and none without adds', () => {
    expect(timelineView(pull, timeline, spec).adds).toEqual([
      { from: 16, to: 22, title: 'On adds 16.0–22.0 s' },
      { from: 34, to: 40, title: 'On adds 34.0–40.0 s' },
    ])
    const a = review('night-a')
    expect(timelineView(a.pull, a.timeline, spec).adds).toEqual([])
    expect(timelineView(pull, undefined, spec).adds).toEqual([])
  })
})
