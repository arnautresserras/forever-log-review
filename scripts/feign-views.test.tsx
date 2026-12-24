// A feign never reads as a death or a new life in the shared views (plan 014 T07).
import { readFileSync } from 'node:fs'
import { renderToString } from 'preact-render-to-string'
import { describe, expect, it } from 'vitest'
import { buildCard } from '../src/card.ts'
import { Night } from '../src/night.tsx'
import { PullCard } from '../src/pull.tsx'
import type { Pull, Report } from '../src/specs/deep-sub/report.ts'
import type { Timeline } from '../src/specs/deep-sub/timeline.ts'
import { buildSummary } from '../src/summary.ts'
import { feignSpans, timelineView } from '../src/timeline.ts'
import { loadSpec } from './rules.ts'

const deepSub = loadSpec()
const spec = { ...deepSub, card: { ...deepSub.card, feignMarker: 'Feign Death' } }
const stored: Timeline = { alive: [], adds: [], casts: [], cp: [], auras: [], deadly: [], energy: [], free: [] }
const sim = (JSON.parse(readFileSync('test-logs/sim-deep-sub.oracle.json', 'utf8')) as Report).pulls[0]

// A 160 s wipe with these lives and deaths.
const wipe = (alive_segments: number[][], ...deaths: number[]): Pull => ({
  ...sim, pull: 1, kill: false, duration_s: 160, alive_segments,
  died_at_s: deaths[0] ?? null, deaths: deaths.map((at_s) => ({ at_s, killing_blow: null, recap: [] })),
})

const CASES = {
  'a feign mid-pull': {
    pull: wipe([[0, 7.4], [10.6, 160]]), feigns: [[7.4, 10.6]], dead: [], markers: ['Feign Death 7.4 s'], outcome: 'survived',
  },
  'a feign until the end': {
    pull: wipe([[0, 150]]), feigns: [[150, 160]], dead: [], markers: ['Feign Death 150.0 s'], outcome: 'survived',
  },
  'a feign, then a death': {
    pull: wipe([[0, 7.4], [10.6, 157.9]], 157.9), feigns: [[7.4, 10.6]], dead: [[157.9, 160]],
    markers: ['Feign Death 7.4 s', 'Died 157.9 s'], outcome: 'died at 157.9 s, dead at the wipe',
  },
  'a death while feigned': {
    pull: wipe([[0, 50]], 55), feigns: [[50, 55]], dead: [[55, 160]],
    markers: ['Feign Death 50.0 s', 'Died 55.0 s'], outcome: 'died at 55.0 s, dead at the wipe',
  },
  'a death while feigned, then a res': {
    pull: wipe([[0, 50], [80, 160]], 55), feigns: [[50, 55]], dead: [[55, 80]],
    markers: ['Feign Death 50.0 s', 'Died 55.0 s', 'Battle-rez ≈80.0 s'], outcome: 'died at 55.0 s, battle-rezzed, alive at the wipe',
  },
  'a death, a res, then a feign until the end': {
    pull: wipe([[0, 40], [60, 100]], 40), feigns: [[100, 160]], dead: [[40, 60]],
    markers: ['Died 40.0 s', 'Battle-rez ≈60.0 s', 'Feign Death 100.0 s'], outcome: 'died at 40.0 s, battle-rezzed, alive at the wipe',
  },
  'a death and a res, no feign': {
    pull: wipe([[0, 40], [60, 160]], 40), feigns: [], dead: [[40, 60]],
    markers: ['Died 40.0 s', 'Battle-rez ≈60.0 s'], outcome: 'died at 40.0 s, battle-rezzed, alive at the wipe',
  },
}

describe.each(Object.entries(CASES))('%s', (_, c) => {
  const report: Report = {
    player: 'Testrogue-Realm-EU', guid: 'Player-1-0000000A', pulls: [c.pull], left_out: [], builds: [{ class: 'Rogue', tree: 'Subtlety' }],
  }
  const view = timelineView(c.pull, undefined, spec)
  const titles = c.feigns.map(([a, b]) => `Feigning ${a.toFixed(1)}–${b.toFixed(1)} s`)

  it('tells feigns from deaths', () => {
    expect(feignSpans(c.pull).map((x) => [x.from, x.to])).toEqual(c.feigns)
  })

  it('timeline', () => {
    expect(view.feigns.map((x) => x.title)).toEqual(titles)
    expect(view.dead).toEqual(c.dead)
    expect(view.markers.map((m) => m.label)).toEqual(c.markers)
    expect(view.markers.map((m) => m.kind)).toEqual(c.markers.map((l) => (l.startsWith('Feign') ? 'feign' : l.startsWith('Died') ? 'death' : 'rez')))
    expect(view.legend.some((l) => l.label === 'Feigning')).toBe(c.feigns.length > 0)
    // Alive, dead and feigned time tile the pull: no gap, no overlap.
    const spans = [...c.pull.alive_segments, ...view.dead, ...view.feigns.map((x) => [x.from, x.to])].sort((a, b) => a[0] - b[0])
    expect([0, ...spans.map((s) => s[1])]).toEqual([...spans.map((s) => s[0]), 160])
  })

  it('card', () => {
    const card = buildCard({ report, findings: [], spec, pull: 1 })!
    expect(card.outcome).toBe(`Wipe at 160.0 s · ${c.outcome}`)
    const html = renderToString(<PullCard card={card} prefix="" />)
    expect([...html.matchAll(/class="tl-feign".*?<title>(.*?)<\/title>/g)].map((m) => m[1])).toEqual(titles)
  })

  it('night bar', () => {
    const summary = buildSummary({ report, findings: [], unclassified: [], spec, source: () => undefined })
    const html = renderToString(
      <Night summary={summary} prefix="" open={new Set([c.pull.encounter_id])} onToggle={() => {}} onOpen={() => {}} focus={undefined} onFocused={() => {}} />,
    )
    expect(html).toContain('class="bar-fill"')
    const drawn = [...html.matchAll(/<span class="bar-fill feign" style="left:\s*([\d.]+)%;\s*width:\s*([\d.]+)%;?" title="(.*?)"/g)]
    expect(drawn.map((m) => m[3])).toEqual(titles)
    drawn.forEach((m, i) => {
      const [a, b] = c.feigns[i]
      expect(Number(m[1])).toBeCloseTo((a / 160) * 100)
      expect(Number(m[2])).toBeCloseTo(((b - a) / 160) * 100)
    })
  })
})

describe('rounded times', () => {
  it('a life that ends at a death, off by rounding, is no feign', () => {
    const p = wipe([[0, 40], [60, 160]], 40)
    const view = timelineView(p, { ...stored, alive: [[0, 40.0499], [60.0312, 159.9512]] }, spec)
    expect(view.feigns).toEqual([])
    expect(view.dead).toEqual([[40.0499, 60.0312]])
    expect(view.markers.map((m) => m.kind)).toEqual(['death', 'rez'])
  })

  it('a feign keeps the timeline\'s own times', () => {
    const view = timelineView(wipe([[0, 7.4], [10.6, 160]]), { ...stored, alive: [[0, 7.4213], [10.5871, 160.0312]] }, spec)
    expect(view.feigns).toEqual([{ from: 7.4213, to: 10.5871, title: 'Feigning 7.4–10.6 s' }])
    expect(view.dead).toEqual([])
    expect(view.markers.map((m) => m.kind)).toEqual(['feign'])
  })
})
