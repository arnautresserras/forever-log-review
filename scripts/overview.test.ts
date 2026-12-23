import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildFindings } from '../src/specs/deep-sub/findings.ts'
import type { Pull, Report } from '../src/specs/deep-sub/report.ts'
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

describe('night overview', () => {
  const first = sim().encounter_id
  const other = (kill: boolean): Pull => ({ ...sim(), encounter_id: '9999', encounter: 'Second Boss', kill, alive_s: 60, boss_s: 60 })
  // Boss A, boss B, boss A: rows follow first appearance, as the sections do.
  const report = asReport([{ ...sim(), kill: false }, other(true), { ...sim(), kill: true }, other(true), other(false)])
  const s = buildSummary({ report, findings: buildFindings(report, rules), unclassified: [], spec, source: () => undefined })

  it('one row per boss, in section order', () => {
    expect(s.overview.map((r) => r.encounterId)).toEqual([first, '9999'])
    expect(s.overview.map((r) => r.encounterId)).toEqual(s.sections.map((x) => x.encounterId))
    expect(s.overview[1].encounter).toBe('Second Boss')
  })

  it('pulls and kills counts', () => {
    expect(s.overview.map((r) => [r.pulls, r.kills])).toEqual([
      [2, 1],
      [3, 2],
    ])
  })

  it('score and delta are the section score row', () => {
    s.overview.forEach((r, i) => {
      expect(r.score).toEqual(s.sections[i].score.night)
      expect(r.delta).toEqual(s.sections[i].score.delta)
    })
    const prev = new Map([[first, { night: '2026-12-07', pulls: 3, fired: {}, score: 10 }]])
    const withPrev = buildSummary({ report, findings: buildFindings(report, rules), unclassified: [], spec, source: () => undefined, previous: prev })
    expect(withPrev.overview[0].delta).toBeDefined()
    expect(withPrev.overview[0].delta).toEqual(withPrev.sections[0].score.delta)
  })

  it('tiers are the section tables as fired of rows', () => {
    s.overview.forEach((r, i) => {
      expect(r.tiers).toEqual(s.sections[i].tables.map((t) => ({ tier: t.tier, fired: t.fired, of: t.rows.length })))
    })
    expect(s.overview[0].tiers.map((t) => t.tier)).toEqual(['FIX', 'WATCH', 'INFO'])
    expect(s.overview.flatMap((r) => r.tiers).every((t) => t.of > 0)).toBe(true)
  })
})
