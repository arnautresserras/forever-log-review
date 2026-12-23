import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { buildReport, type Report } from '../src/specs/deep-sub/report.ts'
import { buildTimelines, type Timeline } from '../src/specs/deep-sub/timeline.ts'
import { timelineView, type TimelineView } from '../src/timeline.ts'
import { loadRules, loadSpec } from './rules.ts'

const rules = loadRules()
const spec = loadSpec(rules)
const logs = readdirSync('test-logs').filter((f) => f.endsWith('.txt')).sort()

const energyOf = (view: TimelineView) => view.charts.find((c) => c.label === 'Energy')!

function views(f: string) {
  const parser = createParser()
  parser.push(readFileSync(`test-logs/${f}`, 'utf8'))
  const facts = parser.finish()
  const guid = findPlayer(facts, 'Testrogue-Realm-EU')
  const report = buildReport(facts, guid, rules) as Report
  const timelines = buildTimelines(facts, guid, rules) as Timeline[]
  return report.pulls.map((pull, k) => ({ pull, tl: timelines[k], view: timelineView(pull, timelines[k], spec) }))
}

describe('timeline view (plan 007 T05)', () => {
  it.each(logs)('%s', (f) => {
    for (const { pull, tl, view } of views(f)) {
      expect(view.lanes.map((l) => l.name)).toEqual([...rules.spec.timeline.lanes, 'Other'])
      expect(view.lanes.reduce((n, l) => n + l.marks.length, 0)).toBe(tl.casts.length)

      // Dead and alive spans tile [0, duration] with no gap or overlap.
      const spans = [...view.dead, ...tl.alive].sort((a, b) => a[0] - b[0])
      expect(spans[0][0]).toBe(0)
      for (let i = 1; i < spans.length; i++) expect(spans[i][0]).toBe(spans[i - 1][1])
      expect(spans.at(-1)?.[1]).toBeCloseTo(pull.duration_s, 1)

      for (const l of view.lanes) {
        for (const m of l.marks.filter((x) => x.highlight)) {
          expect(view.windows.some((w) => w.from < m.t && m.t <= w.to)).toBe(true)
        }
      }
      const energy = energyOf(view)
      for (const e of energy.points) {
        expect(e.value).toBeGreaterThanOrEqual(0)
        expect(e.value).toBeLessThanOrEqual(energy.max)
      }
    }
  })

  it('a pull with no stored timeline is missing and has no lanes', () => {
    const [{ pull }] = views('battle-rez.txt')
    const view = timelineView(pull, undefined, spec)
    expect(view.missing).toBe(true)
    expect(view.lanes).toEqual([])
    expect(view.windows).toEqual([])
    expect(view.charts).toEqual([])
    expect(view.auras).toEqual([])
    expect(view.dead.length).toBeGreaterThan(0)
    expect(view.markers.map((m) => m.kind)).toContain('rez')
  })

  it('dm-ready-cp.txt has a window with a tier', () => {
    expect(views('dm-ready-cp.txt').some(({ view }) => view.windows.some((w) => w.tier !== undefined))).toBe(true)
  })

  it('resources.txt capped spans sum to energy_capped_s', () => {
    for (const { pull, view } of views('resources.txt')) {
      const capped = energyOf(view).spans.reduce((s, x) => s + (x.to - x.from), 0)
      expect(Math.abs(capped - pull.energy_capped_s)).toBeLessThanOrEqual(0.1)
    }
    expect(views('resources.txt').some(({ view }) => energyOf(view).spans.length > 0)).toBe(true)
  })

  it('the Deadly row is shaded by stacks within the cap', () => {
    const rows = views('deadly-drops.txt').flatMap(({ view }) => view.auras.filter((a) => a.aura === rules.spec.deadly.aura))
    const stacks = rows.flatMap((r) => r.spans.map((s) => s.stacks as number))
    expect(stacks.length).toBeGreaterThan(0)
    for (const s of stacks) expect(s).toBeGreaterThanOrEqual(1)
    for (const s of stacks) expect(s).toBeLessThanOrEqual(rules.spec.deadly.max_stacks)
  })
})
