import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildCard } from '../src/card.ts'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { buildFindings } from '../src/specs/deep-sub/findings.ts'
import { buildReport, type Report } from '../src/specs/deep-sub/report.ts'
import { scoreItems } from '../src/specs/deep-sub/score.ts'
import { buildTimelines, type Timeline } from '../src/specs/deep-sub/timeline.ts'
import { timelineView } from '../src/timeline.ts'
import { loadRules, loadSpec } from './rules.ts'

const rules = loadRules()
const spec = loadSpec(rules)
const parser = createParser()
parser.push(readFileSync('test-logs/free-casts.txt', 'utf8'))
const facts = parser.finish()
const guid = findPlayer(facts, 'Testrogue-Realm-EU')
const report = buildReport(facts, guid, rules) as Report
const [pull] = report.pulls
const timeline = buildTimelines(facts, guid, rules)[0] as Timeline

describe('energy while an aura makes every ability free', () => {
  it('counts energy as capped only outside the aura', () => {
    expect([pull.energy_capped_s, pull.free_casts_s, pull.boss_s]).toEqual([1.5, 20, 40])
    expect(timeline.free).toEqual([[10, 30]])
    const spans = timelineView(pull, timeline, spec).charts[1].spans
    expect(spans.map((s) => [s.from, s.to])).toEqual([[9, 10], [30, 30.5]])
  })

  it('takes the percentage over the time abilities cost energy', () => {
    expect(scoreItems(pull).waste.energy_capped_pct).toBe(7.5)
    const card = buildCard({ report, findings: buildFindings(report, rules), spec, pull: 1 })!
    expect(card.articles.find((a) => a.kind === 'energy-capped')).toMatchObject({
      title: 'Energy capped 7.5% of the time abilities cost energy',
      body: [['1.5 s capped of 20.0 s in which abilities cost energy; 20.0 s of free casts left out.']],
    })
  })

  it('is not checked, and costs no points, when every cast was free', () => {
    const all = { ...pull, energy_capped_s: 0, free_casts_s: pull.boss_s }
    const r = { ...report, pulls: [all] }
    expect(scoreItems(all).waste.energy_capped_pct).toBe(0)
    expect(buildFindings(r, rules).map((f) => f.kind)).not.toContain('energy-capped')
    expect(spec.card.unchecked(all)).toEqual(['energy-capped'])
  })
})
