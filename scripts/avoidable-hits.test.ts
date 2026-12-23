import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildCard } from '../src/card.ts'
import { historyGrid, type PullRecord } from '../src/history.ts'
import { buildFindings } from '../src/specs/deep-sub/findings.ts'
import type { Report } from '../src/specs/deep-sub/report.ts'
import { buildSummary } from '../src/summary.ts'
import { loadRules, loadSpec } from './rules.ts'

const rules = loadRules()
const spec = loadSpec(rules)
const report = (): Report => JSON.parse(readFileSync('test-logs/ground-effect.oracle.json', 'utf8'))
const hits = (me: number, raid_median: number, raid_max = me) => ({ me, raid_median, raid_max })

function articles(r: Report) {
  return buildCard({ report: r, findings: buildFindings(r, rules), spec, pull: 1 })!.articles
}
const article = (r: Report, kind: string) => articles(r).find((a) => a.kind === kind)
function row(r: Report) {
  const s = buildSummary({ report: r, findings: buildFindings(r, rules), unclassified: [], spec, source: () => undefined })
  return s.sections[0].tables.flatMap((t) => t.rows).find((x) => x.kind === 'avoidable-hits')!
}

describe('avoidable hits above the raid median (plan 011 D10)', () => {
  it('names the one ability and carries the only hit table, even after an avoidable death', () => {
    const r = report()
    expect(article(r, 'avoidable-hits')).toEqual({
      tier: 'WATCH',
      kind: 'avoidable-hits',
      icons: ['Unstable Amethyst'],
      title: '3 Unstable Amethyst hits, raid median 1',
      body: [],
      hits: [{ ability: 'Unstable Amethyst', me: 3, median: '1.0', max: 3, bad: true }],
    })
    expect(article(r, 'avoidable-death')).toBeDefined()
    expect(articles(r).filter((a) => a.hits !== undefined)).toHaveLength(1)
  })

  it('leaves the table on the avoidable death when the finding does not fire', () => {
    const r = report()
    r.pulls[0].avoidable_hits = { 'Unstable Amethyst': hits(3, 2) }
    expect(article(r, 'avoidable-hits')).toBeUndefined()
    expect(article(r, 'avoidable-death')!.hits).toMatchObject([{ me: 3, bad: false }])
  })

  it('names several abilities worst first, and marks only those in the table', () => {
    const r = report()
    r.pulls[0].avoidable_hits = { Blizzard: hits(14, 12), Snowdrift: hits(12, 11.5), 'Stalagmite Upheaval': hits(6, 1) }
    const a = article(r, 'avoidable-hits')!
    expect(a.title).toBe('Avoidable hits above the raid: Stalagmite Upheaval, Blizzard')
    expect(a.hits!.map((h) => [h.ability, h.bad])).toEqual([['Blizzard', true], ['Snowdrift', false], ['Stalagmite Upheaval', true]])
  })

  it('shows the worst excess and the trend in the night summary', () => {
    const r = report()
    const [p] = r.pulls
    r.builds = [null, null]
    r.pulls = [p, { ...p, pull: 2, avoidable_hits: { 'Unstable Amethyst': hits(13, 1) } }]
    expect(row(r)).toMatchObject({
      fired: 2, evidence: 'Unstable Amethyst 13 (median 1, pull 2)', trend: { from: '2.0', to: '12.0', arrow: '↑', worse: true },
    })
    r.pulls = [{ ...p, avoidable_hits: {} }]
    expect(row(r)).toMatchObject({ fired: 0, evidence: 'none' })
  })

  it('has a row in the History grid, from the stored hits', () => {
    const r = report()
    const record: PullRecord = {
      key: 'k', schema: 6, guid: r.guid, player: r.player, start: 1797282000, savedAt: '2026-12-16T10:00:00.000Z', commit: 'abc1234',
      spec: 'deep-sub', build: { class: 'Rogue', tree: 'Subtlety' }, pull: r.pulls[0],
    }
    const grid = historyGrid([record], r.guid, spec)[0].rows.find((x) => x.kind === 'avoidable-hits')
    expect(grid).toMatchObject({ tier: 'WATCH', label: 'Avoidable hits above the raid', cells: [{ fired: 1, pulls: 1 }] })
  })
})
