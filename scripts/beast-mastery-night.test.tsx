// The night summary and History of a Beast Mastery hunter (plan 014 T10).
import { readFileSync } from 'node:fs'
import { renderToString } from 'preact-render-to-string'
import { describe, expect, it } from 'vitest'
import { buildCard } from '../src/card.ts'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { HistoryView } from '../src/history-view.tsx'
import { historyGrid, nightOf, toRecords } from '../src/history.ts'
import { Icon } from '../src/icon.tsx'
import { Night } from '../src/night.tsx'
import { buildReview, nightReview } from '../src/review.ts'
import type { OwnPull } from '../src/specs/beast-mastery/report.ts'
import { buildSummary, type PullRow } from '../src/summary.ts'
import { loadBeastMasterySpec } from './rules.ts'

const spec = loadBeastMasterySpec()
const parser = createParser()
parser.push(readFileSync('test-logs/beast-mastery/sim-beast-mastery.txt', 'utf8'))
const facts = parser.finish()
const file = buildReview(facts, findPlayer(facts, 'Testhunter-Realm-EU'), spec)
const sim = nightReview(file, nightOf(file.starts[0]), spec)
const simPull = sim.report.pulls[0] as OwnPull

// The night of the sim's pull, once per edit.
function night(...edits: Partial<OwnPull>[]) {
  const pulls = edits.map((edit, i) => ({ ...simPull, ...edit, pull: i + 1 }))
  const report = { ...sim.report, pulls, builds: pulls.map(() => sim.report.builds[0]) }
  const findings = spec.buildFindings(report, spec.rules)
  const summary = buildSummary({ report, findings, unclassified: [], spec, source: () => undefined })
  return { report, findings, summary, section: summary.sections[0], rows: summary.sections[0].rows as PullRow[] }
}

function draw({ summary }: ReturnType<typeof night>) {
  const open = new Set(summary.sections.map((s) => s.encounterId))
  const none = () => {}
  // Without the icons: their base64 can spell anything.
  return renderToString(<Night summary={summary} prefix="" open={open} onToggle={none} onOpen={none} focus={undefined} onFocused={none} />)
    .replace(/data:[^"]+/g, '')
}
const tile = (n: ReturnType<typeof night>) => n.section.kpis.find((k) => k.label === 'Auto Shot gaps')

describe('the Beast Mastery night summary', () => {
  it("shows the card's DPS, and both hawk slot spells in one casts column", () => {
    const n = night({})
    const card = buildCard({ report: n.report, findings: n.findings, spec, pull: 1 })!
    expect(card.kpis[0].value).toBe('764.3')
    expect(n.rows[0]).toMatchObject({ dps: '764.3', casts: '20', possible: '≤30' })
    expect(n.section).toMatchObject({ castsSpell: 'Summon Hawk', castsLabel: 'Hawk + Arcane casts' })
    expect(draw(n)).toContain('Hawk + Arcane casts')
  })

  it('shows the real Serpent Sting %, red only in the pull whose judged one is low', () => {
    const low = { boss_s: 100, uptime_pct: { ...simPull.uptime_pct, 'Serpent Sting': 60 } }
    const n = night({ ...low, sting: { down_s: 40, down_affordable_s: 10 } }, { ...low, sting: { down_s: 40, down_affordable_s: 30 } })
    expect(n.findings.filter((f) => f.kind === 'sting-uptime').map((f) => f.pull)).toEqual([2])
    expect(n.rows.map((r) => r.uptimes)).toEqual([[{ value: '60.0', bad: false }], [{ value: '60.0', bad: true }]])
    expect(draw(n).match(/class="bad"/g)).toHaveLength(1)
  })

  it("weighs the Auto Shot gap tile by each pull's boss time", () => {
    // 20 s in 1 minute and 10 s in 4: 30 s over 5 minutes, not the mean of 20 and 2.5.
    const gap = (gap_s: number) => [{ from_s: 1, gap_s }]
    expect(tile(night({ boss_s: 60, auto_shot_gaps: gap(20) }, { boss_s: 240, auto_shot_gaps: gap(10) }))?.value).toBe('6.0 s/min')
    expect(tile(night({ boss_s: 0, auto_shot_gaps: [] }))?.value).toBe('—')
  })
})

it("History lists the hunter's own findings", () => {
  const records = toRecords(file.report, file.starts, file.zones, { savedAt: '2026-01-01T00:00:00.000Z', commit: 'test' }, file.timelines, spec.id)
  const grid = historyGrid(records, file.report.guid, spec)
  expect(grid[0].rows.map((r) => r.kind).sort()).toEqual(
    Object.entries(spec.rules.spec.findings).filter(([, r]) => r.tier !== 'INFO').map(([k]) => k).sort())
  const page = renderToString(<HistoryView grid={grid} player="Testhunter" spec={spec} />)
  expect(page).toContain('Serpent Sting')
  expect(page).toContain(renderToString(<Icon name="Hunter" size={36} />))
})
