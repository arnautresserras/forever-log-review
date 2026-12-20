import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { nightOf, toRecords } from '../src/history.ts'
import { buildReview, nightReview, reviewNights } from '../src/review.ts'
import { loadRules } from './rules.ts'

// test-logs/merged.txt: night A holds two dungeon pulls, the player's raid pull and two left-out
// raid pulls; night B holds one raid pull (plan 009 T01).
const rules = loadRules()
const parser = createParser()
parser.push(readFileSync('test-logs/merged.txt', 'utf8'))
const facts = parser.finish()
const review = buildReview(facts, findPlayer(facts, 'Testrogue-Realm-EU'), rules)
const nights = reviewNights(review)
const [newer, older] = nights.map((n) => n.night)

describe('review nights', () => {
  it('lists 2 nights, newest first, one Chillhowl pull each', () => {
    expect(nights).toHaveLength(2)
    expect(newer > older).toBe(true)
    expect(nights.map((n) => [n.bosses, n.pulls])).toEqual([[['Chillhowl'], 1], [['Chillhowl'], 1]])
  })

  it('has one start per reviewed pull', () => {
    expect(review.starts).toHaveLength(review.report.pulls.length)
    expect(review.timelines).toHaveLength(review.report.pulls.length)
  })

  it('saves records on the same 2 nights', () => {
    const records = toRecords(review.report, review.starts, { savedAt: '', commit: '' }, review.timelines)
    expect([...new Set(records.map((r) => nightOf(r.start)))].sort()).toEqual([older, newer])
  })

  it('gives each left-out pull the start of its encounter', () => {
    expect(review.leftOut.map((l) => l.start)).toEqual([1, 2, 4, 5].map((i) => facts.encounters[i - 1].start))
  })

  it('slices the older night: pull 1 only and the four left-out pulls', () => {
    const n = nightReview(review, older, rules)
    expect(n.report.pulls.map((p) => p.pull)).toEqual([1])
    expect(n.leftOut.map((l) => l.index)).toEqual([1, 2, 4, 5])
    expect(n.report.left_out.map((l) => l.index)).toEqual([1, 2, 4, 5])
    expect(n.findings.every((f) => f.pull === 1)).toBe(true)
    expect(n.findings.some((f) => f.kind === 'dm-wait')).toBe(true)
  })

  it('slices the newer night: its pull renumbered 1, nothing left out', () => {
    const n = nightReview(review, newer, rules)
    expect(n.report.pulls.map((p) => p.pull)).toEqual([1])
    expect(n.starts).toEqual([review.starts[1]])
    expect(n.leftOut).toEqual([])
    expect(n.findings.some((f) => f.kind === 'dm-wait')).toBe(false)
  })

  it('keeps each night\'s unclassified abilities to that night', () => {
    const count = (night: string) =>
      nightReview(review, night, rules).unclassified.flatMap((u) => u.spells).find((s) => s.name === 'Rime Shard')?.pulls
    expect([count(older), count(newer)]).toEqual([1, 1])
  })
})
