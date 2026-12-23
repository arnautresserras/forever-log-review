// A second spec, made up here, goes through the summary, History and the pull card on shared pull keys alone (plan 012 D4).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildCard } from '../src/card.ts'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { selectPulls } from '../src/core/pull.ts'
import { buildShared, type Report, type SharedPull } from '../src/core/shared.ts'
import { historyGrid, toRecords } from '../src/history.ts'
import { scoreOf } from '../src/specs/score.ts'
import { addTimeArticle } from '../src/specs/shared-articles.ts'
import { findingsOf, sharedFindings } from '../src/specs/shared-findings.ts'
import type { BaseRules, FindingDefs, SharedTimeline, Spec } from '../src/specs/spec.ts'
import { buildSummary } from '../src/summary.ts'

const rules: BaseRules = {
  spec: 'Stub Mage',
  class: 'Mage',
  tree: 'Frost',
  sources: [],
  detect_spells: [],
  pulls: { min_raid_size: 6 },
  cooldowns_s: { Garrote: 10 },
  uptime_auras: ['Garrote'],
  death_recap_s: 6,
  top_rank: {},
  findings: {
    'short-pull': { tier: 'FIX', label: 'Short pull', icon: 'Mage' },
    'add-time': { tier: 'WATCH', label: 'Time on adds', icon: 'Mage' },
  },
  score: {
    captured: { date: '', source: '', length_s: 0, gear: '', talents: '', provisional: true },
    min_alive_s: 1,
    bands: { watch: 50, ok: 80 },
    groups: { only: { label: 'Only', items: { on_boss: { label: 'On boss', icon: 'Mage', baseline: 1, zero: 0 } } } },
  },
}

const findings: FindingDefs<SharedPull, BaseRules> = {
  'short-pull': {
    check: (p) => (p.duration_s < 1000 ? { count: 1, value: p.duration_s } : undefined),
    evidence: (pulls) => `${pulls.length} short`,
    trend: { of: (p) => p.duration_s, unit: ' s' },
  },
  'add-time': sharedFindings['add-time'],
}

interface ManaTimeline extends SharedTimeline { mana: { t: number; value: number }[] }

const stub: Spec = {
  id: 'stub',
  rules: { spec: rules, encounters: {} },
  buildReport: (facts, guid, r) => {
    const { pulls, left_out } = selectPulls(facts, guid, r.spec.pulls.min_raid_size)
    return { player: 'Testrogue-Realm-EU', guid, pulls: pulls.map((enc, i) => buildShared(facts, enc, i + 1, guid, r).pull), left_out, builds: pulls.map(() => null) }
  },
  buildTimelines: () => [],
  timelineKeys: ['mana'],
  buildFindings: (report, r) => findingsOf(findings, report, r),
  scorePull: (p, r) => scoreOf(p.boss_s, { only: { on_boss: p.boss_s / p.alive_s } }, [], r.spec.score),
  findings,
  summary: {
    kpis: (pulls) => [{ label: 'Stub pulls', value: String(pulls.length) }],
    auras: () => ({ names: ['Garrote'], min_pct: 90 }),
    castSpell: () => 'Garrote',
  },
  card: {
    kpis: () => [{ label: 'Stub KPI', value: '1' }],
    articles: {
      'short-pull': ({ p }) => ({
        title: `Only ${p.duration_s} s`,
        body: [],
        table: { class: 'stub', columns: [{ label: '#' }], rows: [[{ class: 'num', text: '1' }]] },
      }),
      'add-time': addTimeArticle('the score'),
    },
    unchecked: () => [],
    uptimeLine: () => ({ names: ['Garrote'], min_pct: 90 }),
    scoreFormats: { only: { on_boss: (v) => v.toFixed(2) } },
    skippedItem: 'Skipped',
    newLife: { marker: 'Back', outcome: 'back' },
  },
  timeline: (_p, tl) => ({
    lanes: [{ name: 'Casts', kind: 'icons', marks: [] }],
    windows: [],
    charts: [{
      label: 'Mana', icon: 'Mage', class: 'tl-energy', max: 100, scale: [{ value: 0 }, { value: 100 }],
      points: (tl as ManaTimeline).mana, toEnd: true, spans: [],
    }],
    auras: [],
    legend: [{ class: 'energy', label: 'Mana' }],
  }),
}

const parser = createParser()
parser.push(readFileSync('test-logs/night-a.txt', 'utf8'))
const facts = parser.finish()
const guid = findPlayer(facts, 'Testrogue-Realm-EU')
const built = stub.buildReport(facts, guid, stub.rules)
// The first pull also spent 5 s on an add.
const report: Report = {
  ...built,
  pulls: built.pulls.map((p, i) => (i === 0 ? { ...p, boss_s: p.alive_s - 5, add_segments: [[0, 5]] } : p)),
}
const n = report.pulls.length

describe('a spec with shared pull keys only', () => {
  it('has a night summary of its own findings, KPIs and columns', () => {
    const s = buildSummary({
      report, findings: stub.buildFindings(report, stub.rules), unclassified: [], spec: stub, source: () => undefined,
    })
    expect(s.eyebrow).toBe('Night summary · Stub Mage')
    expect(s.sections).toHaveLength(1)
    const [boss] = s.sections
    expect(boss.kpis.map((k) => k.label)).toEqual(['Pulls with a FIX', 'Alive', 'Died', 'Stub pulls', 'Raid rank'])
    expect(boss.tables.map((t) => t.rows.map((r) => [r.kind, r.fired, r.evidence]))).toEqual([
      [['short-pull', n, `${n} short`]],
      [['add-time', 1, '5.0 s in 1 pull']],
      [],
    ])
    expect(boss.uptimeAuras).toEqual(['Garrote'])
    expect(boss.castsSpell).toBe('Garrote')
    expect(boss.rows.every((r) => 'uptimes' in r && r.uptimes.length === 1)).toBe(true)
    expect(boss.score.scored).toBe(n)
  })

  it('has a History grid of its own findings', () => {
    const starts = facts.encounters.map((e) => e.start)
    const records = toRecords(report, starts, [], { savedAt: '2026-01-01T00:00:00.000Z', commit: 'stub' }, [], stub.id)
    const [boss] = historyGrid(records, guid, stub)
    expect(boss.rows.map((r) => [r.kind, r.tier, r.cells])).toEqual([
      ['short-pull', 'FIX', [{ fired: n, pulls: n }]],
      ['add-time', 'WATCH', [{ fired: 1, pulls: n }]],
    ])
    expect(boss.score[0].band).toBeDefined()
  })

  const findings = stub.buildFindings(report, stub.rules)

  it('has a pull card with its own articles and a chart of its own resource', () => {
    const mana = [{ t: 0, value: 100 }, { t: 4, value: 60 }]
    const timeline: ManaTimeline = { alive: [[0, report.pulls[0].duration_s]], adds: [[0, 5]], mana }
    const card = buildCard({ report, findings, spec: stub, pull: 1, timelines: [timeline] })!
    expect(card.timeline.missing).toBe(false)
    expect(card.timeline.charts.map((c) => [c.label, c.points])).toEqual([['Mana', mana]])
    expect(card.timeline.windows).toEqual([])
    expect(card.timeline.legend.map((e) => e.label)).toEqual(['Mana', 'Dead', 'On adds'])
    expect(card.kpis.map((k) => k.label)).toEqual(['DPS while alive', 'Raid rank', 'Stub KPI'])
    expect(card.articles.map((a) => [a.tier, a.kind, a.icons, a.table?.class])).toEqual([
      ['FIX', 'short-pull', ['Mage'], 'stub'],
      ['WATCH', 'add-time', ['Mage'], undefined],
    ])
    expect(card.passed).toEqual([])
    expect(card.score).toMatchObject({ groups: [{ label: 'Only', items: [{ label: 'On boss', baseline: '1.00' }] }] })
  })

  it('has a pull card without a stored timeline', () => {
    const { timeline } = buildCard({ report, findings, spec: stub, pull: 1, timelines: [undefined] })!
    expect(timeline).toMatchObject({ missing: true, lanes: [], charts: [], auras: [], dead: [] })
    expect(timeline.duration).toBe(report.pulls[0].duration_s)
  })
})
