import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { nightOf, toRecords } from '../src/history.ts'
import { buildReview, nightReview, noRaidPulls, reviewNights } from '../src/review.ts'
import { leftOutRows } from '../src/summary.ts'
import { loadRules, loadSpec } from './rules.ts'

// test-logs/merged.txt: night A holds two dungeon pulls, the player's raid pull and two left-out
// raid pulls; night B holds one raid pull (plan 009 T01).
const rules = loadRules()
const spec = loadSpec(rules)
const parser = createParser()
parser.push(readFileSync('test-logs/merged.txt', 'utf8'))
const facts = parser.finish()
const review = buildReview(facts, findPlayer(facts, 'Testrogue-Realm-EU'), spec)
const nights = reviewNights(review, () => undefined)
const [newer, older] = nights.map((n) => n.night)

describe('review nights', () => {
  it('lists 2 nights, newest first, one Barrow Deeps pull each', () => {
    expect(nights).toHaveLength(2)
    expect(newer > older).toBe(true)
    expect(nights.map((n) => [n.name, n.pulls])).toEqual([['The Barrow Deeps', 1], ['The Barrow Deeps', 1]])
  })

  it('has one start per reviewed pull', () => {
    expect(review.starts).toHaveLength(review.report.pulls.length)
    expect(review.timelines).toHaveLength(review.report.pulls.length)
  })

  it('names both raid pulls The Barrow Deeps, night B through Winterspring', () => {
    expect(review.zones).toHaveLength(review.starts.length)
    expect(review.zones).toEqual(['The Barrow Deeps', 'The Barrow Deeps'])
  })

  it('saves records on the same 2 nights, with their zone', () => {
    const records = toRecords(review.report, review.starts, review.zones, { savedAt: '', commit: '' }, review.timelines, spec.id)
    expect([...new Set(records.map((r) => nightOf(r.start)))].sort()).toEqual([older, newer])
    expect(records.map((r) => r.zone)).toEqual(['The Barrow Deeps', 'The Barrow Deeps'])
  })

  it('gives each left-out pull the start of its encounter', () => {
    expect(review.leftOut.map((l) => l.start)).toEqual([1, 2, 4, 5].map((i) => facts.encounters[i - 1].start))
  })

  it('slices the older night: pull 1 only and the four left-out pulls', () => {
    const n = nightReview(review, older, spec)
    expect(n.report.pulls.map((p) => p.pull)).toEqual([1])
    expect(n.leftOut.map((l) => l.index)).toEqual([1, 2, 4, 5])
    expect(n.report.left_out.map((l) => l.index)).toEqual([1, 2, 4, 5])
    expect(n.findings.every((f) => f.pull === 1)).toBe(true)
    expect(n.findings.some((f) => f.kind === 'dm-wait-near')).toBe(true)
  })

  it('slices the newer night: its pull renumbered 1, nothing left out', () => {
    const n = nightReview(review, newer, spec)
    expect(n.report.pulls.map((p) => p.pull)).toEqual([1])
    expect(n.starts).toEqual([review.starts[1]])
    expect(n.zones).toEqual([review.zones[1]])
    expect(n.leftOut).toEqual([])
    expect(n.findings.some((f) => f.kind === 'dm-wait-near')).toBe(false)
  })

  it('keeps each night\'s unclassified abilities to that night', () => {
    const count = (night: string) =>
      nightReview(review, night, spec).unclassified.flatMap((u) => u.spells).find((s) => s.name === 'Rime Shard')?.pulls
    expect([count(older), count(newer)]).toEqual([1, 1])
  })
})

describe('left-out rows and the no-raid state', () => {
  it('labels each left-out pull with its log time and reason', () => {
    const n = nightReview(review, older, spec)
    expect(leftOutRows(n.leftOut).map((r) => [r.encounter, r.time, r.reason])).toEqual([
      ['Testgatekeeper', '18:01', 'not a raid pull'],
      ['Testgatekeeper', '19:01', 'not a raid pull'],
      ['Chillhowl', '21:10', 'no raid roster in the log'],
      ['Chillhowl', '21:20', "you weren't in this pull"],
    ])
  })

  it('is undefined for a log with a raid pull that has a roster', () => {
    expect(noRaidPulls(facts, rules.spec.pulls.min_raid_size)).toBeUndefined()
  })

  it('lists every pull of a log holding only dungeon runs', () => {
    const text = readFileSync('test-logs/merged.txt', 'utf8')
    const dungeons = createParser()
    dungeons.push(text.slice(0, text.indexOf('ENCOUNTER_START,3491')).replace(/[^\n]*$/, ''))
    const only = dungeons.finish()
    expect(only.encounters).toHaveLength(2)
    expect(noRaidPulls(only, rules.spec.pulls.min_raid_size)?.map((l) => l.reason)).toEqual(['not-raid', 'not-raid'])
  })
})
