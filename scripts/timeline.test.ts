import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { buildReport, type Report } from '../src/specs/deep-sub/report.ts'
import { buildTimelines, readyWindows, type Timeline } from '../src/specs/deep-sub/timeline.ts'
import { loadRules } from './rules.ts'
import { checkTimelines } from './timeline-check.ts'

const rules = loadRules()
const logs = readdirSync('test-logs').filter((f) => f.endsWith('.txt')).sort()

function review(f: string) {
  const parser = createParser()
  parser.push(readFileSync(`test-logs/${f}`, 'utf8'))
  const facts = parser.finish()
  const guid = findPlayer(facts, 'Testrogue-Realm-EU')
  return { report: buildReport(facts, guid, rules) as Report, timelines: buildTimelines(facts, guid, rules) as Timeline[] }
}

const times = (tl: Timeline): number[] => [
  ...tl.alive.flat(),
  ...tl.casts.map((c) => c.t),
  ...tl.cp.map((p) => p.t),
  ...tl.auras.flatMap((a) => [a.from, a.to]),
  ...tl.deadly.map((d) => d.t),
  ...tl.energy.map((e) => e.t),
]

describe('timeline primitives agree with the report (plan 007 D9)', () => {
  it.each(logs)('%s', (f) => {
    const { report, timelines } = review(f)
    expect(checkTimelines(report, timelines, rules)).toEqual([])
    report.pulls.forEach((pull, k) => {
      for (const t of times(timelines[k])) {
        expect(t).toBeGreaterThanOrEqual(0)
        // duration_s is rounded to 0.1 s, so the encounter end can sit up to 0.05 s past it.
        expect(t).toBeLessThanOrEqual(pull.duration_s + 0.05)
        expect(Math.round(t * 10000) / 10000).toBe(t)
      }
    })
  })

  it('cp-carry.txt starts the pull with the carried combo points', () => {
    const { timelines } = review('cp-carry.txt')
    expect(timelines[0].cp[0].t).toBe(0)
    expect(timelines[0].cp[0].cp).toBeGreaterThan(0)
  })

  it('deadly-drops.txt records a drop to 0 stacks', () => {
    const { timelines } = review('deadly-drops.txt')
    expect(timelines.some((tl) => tl.deadly.some((d) => d.stacks === 0))).toBe(true)
  })

  it('resources.txt carries energy samples with cast costs, within the cap', () => {
    const { timelines } = review('resources.txt')
    const energy = timelines.flatMap((tl) => tl.energy)
    expect(energy.some((e) => e.cost > 0)).toBe(true)
    for (const e of energy) {
      expect(e.energy).toBeGreaterThanOrEqual(0)
      expect(e.energy).toBeLessThanOrEqual(rules.spec.energy_cap)
    }
  })

  it('dm-ready-cp.txt has a window held at the ready CP, and the rules are read, not copied', () => {
    const { timelines } = review('dm-ready-cp.txt')
    expect(timelines.some((tl) => readyWindows(tl, rules.spec).some((w) => w.held.length > 0))).toBe(true)
    const strict = { ...rules.spec, death_mark_wait_min_s: 1000 }
    for (const tl of timelines) expect(readyWindows(tl, strict)).toEqual([])
  })

  it('a broken timeline is named by pull and key', () => {
    const { report, timelines } = review('deadly-drops.txt')
    const broken = timelines.map((tl) => ({ ...tl, casts: tl.casts.slice(1), auras: [] }))
    const out = checkTimelines(report, broken, rules)
    expect(out.some((m) => /^pull 1 casts\./.test(m))).toBe(true)
    expect(out.some((m) => /^pull 1 uptime_pct\.Garrote/.test(m))).toBe(true)
    expect(checkTimelines(report, [], rules)).toHaveLength(1)
    const dm = review('dm-ready-cp.txt')
    const flat = dm.timelines.map((tl) => ({ ...tl, cp: [{ t: 0, cp: 0 }] }))
    expect(checkTimelines(dm.report, flat, rules).some((m) => /^pull 1 death_mark_waits\[\d\]\.ready_4cp_s/.test(m))).toBe(true)
    const res = review('resources.txt')
    const capped = res.timelines.map((tl) => ({ ...tl, energy: tl.energy.map((e) => ({ ...e, energy: rules.spec.energy_cap })) }))
    expect(checkTimelines(res.report, capped, rules).some((m) => /^pull 1 energy_capped_s/.test(m))).toBe(true)
  })
})
