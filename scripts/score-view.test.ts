import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildCard, type CardScore } from '../src/card.ts'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { historyGrid, lastNight, nightReport, nightsOf, toRecords, type LastNight } from '../src/history.ts'
import { buildFindings } from '../src/specs/deep-sub/findings.ts'
import { buildReport, type Pull, type Report } from '../src/specs/deep-sub/report.ts'
import type { Rules } from '../src/specs/deep-sub/rules.ts'
import type { ScoreItemRule } from '../src/specs/score.ts'
import { scorePull } from '../src/specs/deep-sub/score.ts'
import { bandOf } from '../src/specs/score.ts'
import { buildTimelines } from '../src/specs/deep-sub/timeline.ts'
import { buildSummary } from '../src/summary.ts'
import { loadRules, loadSpec } from './rules.ts'

const rules = loadRules()
const spec = loadSpec(rules)
const sim = (): Pull => (JSON.parse(readFileSync('test-logs/sim-deep-sub.oracle.json', 'utf8')) as Report).pulls[0]
const asReport = (pulls: Pull[]): Report => ({
  player: 'Testrogue-Realm-EU',
  guid: 'Player-1-0000000A',
  pulls: pulls.map((p, i) => ({ ...p, pull: i + 1 })),
  left_out: [],
  builds: pulls.map(() => ({ class: 'Rogue', tree: 'Subtlety' })),
})
const summary = (r: Report, previous?: Map<string, LastNight>) =>
  buildSummary({ report: r, findings: buildFindings(r, rules), unclassified: [], spec, source: () => undefined, previous })
const scoreOf = (p: Pull) => scorePull(p, rules).score as number

// The sim pull, alive 60 s, with every uptime at 0: it loses the Uptimes group.
function weak(): Pull {
  const p = sim()
  p.alive_s = p.boss_s = 60
  p.uptime_pct = Object.fromEntries(Object.keys(p.uptime_pct).map((k) => [k, 0]))
  p.deadly = { ...p.deadly, pct_at_5: 0 }
  return p
}
const strong = (): Pull => ({ ...sim(), alive_s: 180, boss_s: 180 })
const short = (): Pull => ({ ...sim(), alive_s: rules.spec.score.min_alive_s - 1, boss_s: rules.spec.score.min_alive_s - 1 })

describe('pull card score', () => {
  const card = (p: Pull) => buildCard({ report: asReport([p]), findings: [], spec, pull: 1 })!.score

  it('shapes the score, the four group bars and their hover rows as the mock does', () => {
    const s = card(sim()) as Extract<CardScore, { groups: unknown }>
    expect(s.value).toBe(String(scoreOf(sim())))
    expect(s.band).toBe(bandOf(scoreOf(sim()), rules))
    expect(s.groups.map((g) => [g.label, g.of])).toEqual([['Uptimes', '25'], ['Cooldowns', '25'], ['DM timing', '25'], ['Waste', '25']])
    expect(s.groups.map((g) => g.items[0].of)).toEqual(['5', '12.5', '8.3', '12.5'])
    const items = Object.fromEntries(s.groups.flatMap((g) => g.items).map((i) => [i.label, i]))
    expect(items['Garrote uptime']).toMatchObject({ value: `${sim().uptime_pct['Garrote'].toFixed(1)}%`, baseline: '97.6%' })
    expect(items['Death Mark casts vs possible'].baseline).toBe('89%')
    expect(items['Ruptures while Death Mark ready, per minute'].baseline).toBe('0.00')
    expect(items['First Death Mark, s'].baseline).toBe('2.0')
    for (const g of s.groups) {
      expect(g.points).toMatch(/^\d+\.\d$/)
      expect(g.band).toBe(bandOf(g.pct as number, rules))
      for (const i of g.items) expect(i.points).toMatch(/^\d+\.\d$/)
    }
  })

  it('a Crippling pull shows why Deadly has no points', () => {
    const s = card({ ...sim(), crippling_only: true }) as Extract<CardScore, { groups: unknown }>
    const deadly = s.groups[0].items.find((i) => i.label === 'Deadly Poison at 5 stacks')
    expect(deadly).toEqual({
      label: 'Deadly Poison at 5 stacks', icon: 'Deadly Poison', value: 'Crippling on', baseline: '43.0%', points: '—', of: undefined, band: undefined,
    })
    expect(s.groups[0]).toMatchObject({ of: '25', points: '25.0' })
  })

  it('a pull too short to score shows a dash and the alive time it needed', () => {
    expect(card(short())).toEqual({
      value: '—',
      note: 'Too short to score',
      alive: `${short().alive_s.toFixed(1)} s`,
      needs: `${rules.spec.score.min_alive_s} s`,
    })
  })

  it('bands come from the rules cut-offs', () => {
    const { watch, ok } = rules.spec.score.bands
    expect([watch - 1, watch, ok - 1, ok].map((v) => bandOf(v, rules))).toEqual(['FIX', 'WATCH', 'WATCH', 'OK'])
    const edited = structuredClone(rules)
    edited.spec.score.bands.ok = 101
    expect(bandOf(100, edited)).toBe('WATCH')
  })
})

describe('night summary score', () => {
  const expected = Math.round((scoreOf(weak()) * 60 + scoreOf(strong()) * 180) / 240)

  it('weighted mean: two scored pulls alive 60 s and 180 s give the alive-weighted mean', () => {
    expect(expected).not.toBe(Math.round((scoreOf(weak()) + scoreOf(strong())) / 2))
    const s = summary(asReport([weak(), strong()])).sections[0].score
    expect(s.night).toEqual({ value: String(expected), band: bandOf(expected, rules) })
    expect(s.scored).toBe(2)
  })

  it('null gap: a pull too short to score is a gap in the sparkline and left out of the mean', () => {
    const s = summary(asReport([weak(), short(), strong()])).sections[0].score
    expect(s.spark.map((x) => x.score)).toEqual([scoreOf(weak()), null, scoreOf(strong())])
    expect(s.spark[1]).toEqual({ pull: 2, score: null, band: undefined })
    expect(s.night.value).toBe(String(expected))
    expect(s.scored).toBe(2)
  })

  it('no scored pull gives a dash and no best or worst', () => {
    const s = summary(asReport([short()])).sections[0].score
    expect(s.night).toEqual({ value: '—', band: undefined })
    expect(s.evidence).toBe('no pull long enough to score')
  })

  it('evidence and halves trend', () => {
    const s = summary(asReport([weak(), strong()])).sections[0].score
    expect(s.evidence).toBe(`best ${scoreOf(strong())} (pull 2), worst ${scoreOf(weak())} (pull 1)`)
    expect(s.trend).toEqual({ from: String(scoreOf(weak())), to: String(scoreOf(strong())), arrow: '↑', worse: false })
  })

  it('delta: signed against the previous night', () => {
    const r = asReport([weak(), strong()])
    const prev = (score: number | null) =>
      new Map([[sim().encounter_id, { night: '2026-12-07', pulls: 3, fired: {}, score }]])
    const at = (score: number | null) => summary(r, prev(score)).sections[0].score
    expect(at(expected - 5).delta).toEqual({ text: '+5', sign: 'up' })
    expect(at(expected + 3).delta).toEqual({ text: '−3', sign: 'down' })
    expect(at(expected).delta).toEqual({ text: '±0', sign: 'same' })
    expect(at(expected - 5).last).toEqual({ value: String(expected - 5), band: bandOf(expected - 5, rules) })
    expect(at(null).delta).toBeUndefined()
    expect(at(null).last).toEqual({ value: '—', band: undefined })
    expect(summary(r).sections[0].score.delta).toBeUndefined()
  })
})

describe('History score row and unchecked ranks', () => {
  const meta = { savedAt: '2026-12-16T10:00:00.000Z', commit: 'abc1234' }
  function records(name: string) {
    const parser = createParser()
    parser.push(readFileSync(`test-logs/${name}.txt`, 'utf8'))
    const facts = parser.finish()
    const guid = findPlayer(facts, 'Testrogue-Realm-EU')
    const report = buildReport(facts, guid, rules)
    return toRecords(report, facts.encounters.map((e) => e.start), facts.encounters.map((e) => e.zone), meta, buildTimelines(facts, guid, rules), spec.id)
  }
  const recordsA = records('night-a')
  const recordsB = records('night-b')
  const all = [...recordsB, ...recordsA]
  const guid = recordsA[0].guid
  // The synthetic pulls are alive 30 s, under the real min_alive_s.
  const scoring: Rules = structuredClone(rules)
  scoring.spec.score.min_alive_s = 10

  it('recompute: a History row recomputes after a rules.json baseline change, with no record rewritten', () => {
    const before = JSON.stringify(all)
    const first = historyGrid(all, guid, loadSpec(scoring))[0].score
    expect(first.every((c) => c.value !== '—')).toBe(true)
    const edited = structuredClone(scoring)
    for (const g of Object.values(edited.spec.score.groups)) {
      for (const r of Object.values(g.items as Record<string, ScoreItemRule>)) r.baseline = r.zero + (r.baseline - r.zero) * 2
    }
    const second = historyGrid(all, guid, loadSpec(edited))[0].score
    expect(second).not.toEqual(first)
    expect(JSON.stringify(all)).toBe(before)
  })

  it('a night of pulls too short to score reads a dash', () => {
    expect(historyGrid(all, guid, spec)[0].score).toEqual([
      { value: '—', band: undefined },
      { value: '—', band: undefined },
    ])
  })

  it('a night whose pulls have cast_ids null shows a dash for low-rank, not 0', () => {
    const stored = [...recordsB, ...recordsA.map((r) => ({ ...r, pull: { ...r.pull, cast_ids: null } }))]
    const row = historyGrid(stored, guid, spec)[0].rows.find((r) => r.kind === 'low-rank')!
    // The synthetic logs cast rank-1 IDs, so night B's three pulls all fire low-rank.
    expect(row.cells.map((c) => c.fired)).toEqual([null, 3])

    const prev = lastNight(stored, guid, '2026-12-14', spec)
    expect([...prev.values()][0].fired['low-rank']).toBeNull()
    const report = nightReport(nightsOf(stored, guid).find((n) => n.night === '2026-12-14')!) as Report
    const rows = summary(report, prev).sections.flatMap((s) => s.tables.flatMap((t) => t.rows))
    expect(rows.find((r) => r.kind === 'low-rank')!.last).toBe('—')
  })
})
