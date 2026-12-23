// A pull in another build is stored, counted as a pull and shown as a row, and reaches nothing else (plan 013 D3, D12).
import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildCard } from '../src/card.ts'
import { detectPlayers } from '../src/core/build.ts'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { exportFile, historyGrid, lastNight, nightOf, nightReport, nightsOf, parseImport, toRecords } from '../src/history.ts'
import { buildReview, nightReview } from '../src/review.ts'
import { buildSummary, type SummaryInput } from '../src/summary.ts'
import { loadEnhancementSpec, loadRules, loadSpec } from './rules.ts'

// The test logs' pulls are shorter than a score needs.
const rules = loadRules()
rules.spec.score.min_alive_s = 1
const spec = loadSpec(rules)
const COMBAT = '[(105757,1,5)]'

// The log with the given pulls, counted from 1, played as Combat and wiped.
function review(name: string, combat: number[]) {
  let n = 0
  let ends = 0
  const text = readFileSync(`test-logs/${name}.txt`, 'utf8').replace(/^(.*COMBATANT_INFO,Player-1-0000000A,[^[]*)\[.*\]/gm, (line, head: string) =>
    combat.includes(++n) ? head + COMBAT : line)
    .replace(/^(.*ENCOUNTER_END,.*),1,(\d+)$/gm, (line, head: string, ms: string) => (combat.includes(++ends) ? `${head},0,${ms}` : line))
  const parser = createParser()
  parser.push(text)
  const facts = parser.finish()
  const file = buildReview(facts, findPlayer(facts, 'Testrogue-Realm-EU'), spec)
  const records = toRecords(file.report, file.starts, file.zones, { savedAt: '2026-12-16T10:00:00.000Z', commit: 'abc1234' }, file.timelines, spec.id)
  return { file, records, night: nightReview(file, nightsOf(records, file.report.guid)[0].night, spec) }
}

type NightOf = ReturnType<typeof review>['night']

const guid = 'Player-1-0000000A'
const later = '2026-12-14'
const summary = (night: NightOf, previous?: SummaryInput['previous']) =>
  buildSummary({ ...night, spec, source: () => undefined, previous })

// The same night as if the pull had never been logged; the others keep their numbers.
function without(night: NightOf, pull: number): NightOf {
  const { pulls, builds } = night.report
  const report = { ...night.report, pulls: pulls.filter((p) => p.pull !== pull), builds: builds.filter((_, i) => pulls[i].pull !== pull) }
  return { ...night, report, findings: spec.buildFindings(report, spec.rules) }
}

const mixed = review('night-a', [2])
const subtlety = review('night-a', [])

describe('one Combat pull among Subtlety ones', () => {
  it('has the shared keys only and no timeline', () => {
    const { pulls, builds } = mixed.file.report
    expect(builds.map((b) => b?.tree)).toEqual(['Subtlety', 'Combat', 'Subtlety'])
    expect(pulls[1]).not.toHaveProperty('death_mark_waits')
    expect(pulls[1]).toHaveProperty('avoidable_hits')
    expect(pulls[0]).toHaveProperty('death_mark_waits')
    expect(mixed.file.timelines.map((t) => t !== undefined)).toEqual([true, false, true])
  })

  it('counts in the pulls and wipes, and nowhere else in the summary', () => {
    const got = summary(mixed.night)
    const want = summary(without(mixed.night, 2))
    const { pulls } = mixed.night.report
    expect(got.sections[0].note).toBe('3 pulls, 2 kills, 1 wipe')
    expect(want.sections[0].note).toBe('2 pulls, 2 kills')
    expect(got.sub).toContain('3 pulls')
    expect(got.overview[0].pulls).toBe(3)
    expect(got.overview[0].kills).toBe(pulls.filter((p) => p.kill).length)
    expect(got.sections[0].pulls).toEqual([1, 3])
    expect(got.sections[0].score.night.value).not.toBe('—')
    // Score, findings, trends, Alive, Died and the other rows.
    const own = got.sections[0].rows.filter((r) => !('build' in r))
    expect({ ...got.sections[0], note: '', rows: own }).toEqual({ ...want.sections[0], note: '' })
    expect(got.sections[0].rows.map((r) => r.pull)).toEqual([1, 2, 3])
    expect(got.sections[0].rows[1]).toMatchObject({ pull: 2, build: 'Combat' })
    // The pull would have counted, so the comparison can fail.
    expect(got.sections[0].kpis).not.toEqual(summary(subtlety.night).sections[0].kpis)
  })

  it('leaves findings, lastNight and History as without it', () => {
    const dropped = mixed.records.filter((_, i) => i !== 1)
    expect(mixed.night.findings.some((f) => f.pull === 2)).toBe(false)
    expect(mixed.night.findings.length).toBeGreaterThan(0)
    expect(lastNight(mixed.records, guid, later, spec)).toEqual(lastNight(dropped, guid, later, spec))
    expect([...lastNight(mixed.records, guid, later, spec).values()][0].pulls).toBe(2)
    expect(historyGrid(mixed.records, guid, spec)).toEqual(historyGrid(dropped, guid, spec))
    expect(historyGrid(mixed.records, guid, spec)[0].rows[0].cells[0].pulls).toBe(2)
  })

  it('has no card, and the other cards skip it', () => {
    const card = (pull: number, night = mixed.night) => buildCard({ ...night, spec, pull })
    expect(card(2)).toBeUndefined()
    expect(card(1)).toMatchObject({ prev: undefined, next: 3, position: '1 of 2', title: expect.stringContaining('Pull 1') })
    expect(card(3)).toMatchObject({ prev: 1, next: undefined, position: '2 of 2', title: expect.stringContaining('Pull 3') })
    expect(card(3)!.timeline.missing).toBe(false)
    expect(card(3)).toEqual(card(3, without(mixed.night, 2)))
  })

  it('survives export and import, and reopens as the same night', () => {
    const back = parseImport(JSON.stringify(exportFile(mixed.records, '2026-12-16T12:00:00.000Z')))
    expect(back).toEqual(mixed.records)
    expect(back[1]).not.toHaveProperty('timeline')
    expect(back[1].build).toEqual({ class: 'Rogue', tree: 'Combat' })
    const { pulls, builds } = nightReport(nightsOf(back, guid)[0])
    expect(pulls).toEqual(mixed.night.report.pulls)
    expect(builds).toEqual(mixed.night.report.builds)
  })
})

describe('a night of only Combat pulls', () => {
  const combat = review('night-b', [1, 2, 3])

  it('has a summary with no score', () => {
    const s = summary(combat.night, lastNight(subtlety.records, guid, later, spec))
    expect(s.sections[0].score.night).toEqual({ value: '—', band: undefined })
    expect(s.sections[0].note).toMatch(/^3 pulls/)
    expect(s.sections[0].rows.map((r) => 'build' in r && r.build)).toEqual(['Combat', 'Combat', 'Combat'])
    expect(s.sections[0]).toMatchObject({ kpis: [], tables: [] })
    expect(s.overview[0]).toMatchObject({ pulls: 3, tiers: [] })
    expect(combat.night.findings).toEqual([])
    expect(JSON.stringify(s)).not.toMatch(/NaN|undefined|Infinity/)
  })

  it('is skipped by lastNight and History', () => {
    const all = [...subtlety.records, ...combat.records]
    expect(nightsOf(all, guid)).toHaveLength(2)
    expect(lastNight(all, guid, '2026-12-21', spec)).toEqual(lastNight(subtlety.records, guid, '2026-12-21', spec))
    expect(historyGrid(all, guid, spec)).toEqual(historyGrid(subtlety.records, guid, spec))
    expect(historyGrid(combat.records, guid, spec)).toEqual([])
  })
})

const FIXTURE = 'fixtures/WoWCombatLog-121426_211114.txt'

// The shaman is found by build, so the name stays out of this file (roadmap D1).
it.skipIf(!existsSync(FIXTURE))('the private fixture: 14 wipes, four of them as Restoration', () => {
  const enhancement = loadEnhancementSpec()
  const parser = createParser()
  parser.push(readFileSync(FIXTURE, 'utf8'))
  const facts = parser.finish()
  const [player, ...others] = detectPlayers(facts, [enhancement])
  expect(others).toEqual([])
  const file = buildReview(facts, player.guid, enhancement)
  const night = nightReview(file, nightOf(file.starts[0]), enhancement)
  const { sub, sections } = buildSummary({ ...night, spec: enhancement, source: () => undefined })
  expect(sub).toContain('14 pulls, 14 wipes')
  expect(sections).toHaveLength(1)
  const [{ note, score, kpis, rows }] = sections
  expect(note).toBe('14 pulls, 14 wipes')
  expect(score.spark.map((p) => p.pull)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 13, 14])
  expect(score.scored).toBe(10)
  expect(kpis.find((k) => k.label === 'Died')?.value).toMatch(/\/10 pulls$/)
  expect(rows.map((r) => r.pull)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1))
  expect(rows.filter((r) => 'build' in r).map((r) => [r.pull, 'build' in r && r.build]))
    .toEqual([9, 10, 11, 12].map((n) => [n, 'Restoration']))
})
