import { readdirSync, readFileSync } from 'node:fs'
import { renderToString } from 'preact-render-to-string'
import { describe, expect, it } from 'vitest'
import { buildCard } from '../src/card.ts'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { nightOf } from '../src/history.ts'
import { PullCard } from '../src/pull.tsx'
import { buildReview, nightReview } from '../src/review.ts'
import { spec as deepSub } from '../src/rules.ts'
import { buildReport, type OwnPull } from '../src/specs/enhancement/report.ts'
import { buildTimelines, timelineKeys, type Timeline } from '../src/specs/enhancement/timeline.ts'
import { timelineContent } from '../src/specs/enhancement/timeline-view.ts'
import type { Spec } from '../src/specs/spec.ts'
import { timelineView, type TimelineView } from '../src/timeline.ts'
import { loadEnhancementRules } from './rules.ts'
import { checkEnhancementTimelines } from './timeline-check.ts'

const DIR = 'test-logs/enhancement'
const rules = loadEnhancementRules()
const limits = rules.spec.findings
const logs = readdirSync(DIR).filter((f) => f.endsWith('.txt')).sort()
// Shared code reads only `timeline` and `rules` of the spec here.
const spec = { rules, timeline: timelineContent } as unknown as Spec

function parse(path: string, player: string) {
  const parser = createParser()
  parser.push(readFileSync(path, 'utf8'))
  const facts = parser.finish()
  return { facts, guid: findPlayer(facts, player) }
}

function review(f: string) {
  const { facts, guid } = parse(`${DIR}/${f}`, 'Testshaman-Realm-EU')
  return { report: buildReport(facts, guid, rules), timelines: buildTimelines(facts, guid, rules) }
}

// The first pull of a log, its timeline changed by `edit`.
function first(f: string, edit: (tl: Timeline) => Partial<Timeline> = () => ({})) {
  const { report, timelines } = review(f)
  const pull = report.pulls[0] as OwnPull
  const own = timelines[0] as Timeline
  const tl = { ...own, ...edit(own) }
  return { pull, tl, view: timelineView(pull, tl, spec) }
}

// The view drawn on a rogue's card: Enhancement has no card of its own yet.
function page(timeline: TimelineView): string {
  const { facts, guid } = parse('test-logs/night-a.txt', 'Testrogue-Realm-EU')
  const file = buildReview(facts, guid, deepSub)
  const card = buildCard({ ...nightReview(file, nightOf(file.starts[0]), deepSub), spec: deepSub, pull: 1 })!
  return renderToString(<PullCard card={{ ...card, timeline }} prefix="" />)
}

describe('Enhancement timeline primitives', () => {
  it.each(logs)('%s agree with the report', (f) => {
    const { report, timelines } = review(f)
    expect(checkEnhancementTimelines(report, timelines, rules)).toEqual([])
    for (const tl of timelines) if (tl) expect(Object.keys(tl).sort()).toEqual([...timelineKeys, 'adds', 'alive'].sort())
  })

  it('other-build.txt has a timeline for the Enhancement pull only', () => {
    expect(review('other-build.txt').timelines.map((tl) => tl !== undefined)).toEqual([true, false])
  })

  it('edges.txt keeps what came before the pull', () => {
    const { tl } = first('edges.txt')
    expect(tl.totems).toEqual([
      { t: -5, spell: 'Mana Spring Totem' }, { t: -4, spell: 'Windfury Totem' }, { t: 2, spell: 'Magma Totem' },
    ])
    expect(tl.buffs.filter((b) => b.aura !== 'Maelstrom Ready!')).toEqual([
      { aura: 'Improved Stormstrike', from: 0, to: 6 }, { aura: 'Lightning Shield', from: 0, to: 40 },
    ])
  })

  it('Maelstrom stacks from before the pull start it, and a removal drops them to 0', () => {
    const { facts, guid } = parse(`${DIR}/sim-enhancement.txt`, 'Testshaman-Realm-EU')
    const [whole] = buildTimelines(facts, guid, rules)
    expect(whole?.maelstrom[0]).toEqual({ t: 0, stacks: 0 })
    expect(new Set(whole?.maelstrom.map((x) => x.stacks))).toEqual(new Set([0, 1, 2, 3, 4, 5]))
    // Two stacks went up at 3.95 and 4.74 s; a pull that starts at 5 s carries them.
    const [enc] = facts.encounters
    const [late] = buildTimelines({ ...facts, encounters: [{ ...enc, start: enc.start + 5 }] }, guid, rules)
    expect(late?.maelstrom[0]).toEqual({ t: 0, stacks: 2 })
  })

  it('a broken timeline is named by pull and key', () => {
    const { report, timelines } = review('sim-enhancement.txt')
    const keys = (edit: (tl: Timeline) => Partial<Timeline>) =>
      checkEnhancementTimelines(report, timelines.map((tl) => tl && { ...tl, ...edit(tl) }), rules).join('\n')
    expect(keys((tl) => ({ casts: tl.casts.filter((c) => c.spell !== 'Stormstrike') }))).toMatch(/pull 1 casts\.Stormstrike.*\n(.*\n)*pull 1 stormstrike_holds/)
    expect(keys(() => ({ buffs: [] }))).toMatch(/maelstrom_holds.*\n(.*\n)*pull 1 self_uptime_pct\.Flurry/)
    expect(keys(() => ({ procs: [] }))).toMatch(/windfury\.longest_gap_s/)
    expect(keys(() => ({ auras: [] }))).toMatch(/uptime_pct\.Flame Shock/)
    expect(keys(() => ({ mana: [] }))).toMatch(/mana/)
    expect(keys(() => ({ alive: [[0, 1]] }))).toMatch(/alive_segments/)
  })
})

describe('Enhancement timeline view', () => {
  it.each(['sim-enhancement.txt', 'edges.txt'])('%s has the lanes, rows and one tick per proc', (f) => {
    const { pull, tl, view } = first(f)
    expect(view.lanes.map((l) => [l.name, l.kind])).toEqual([
      ['Stormstrike', 'tall'], ['Lightning Bolt', 'line'], ['Flame Shock', 'line'], ['Earth Shock', 'line'], ['Fire Nova', 'line'], ['Other', 'icons'],
    ])
    expect(view.auras.map((a) => a.aura)).toEqual(['Flame Shock'])
    expect(view.selfAuras?.map((a) => a.aura)).toEqual(['Flurry', 'Improved Stormstrike', 'Lightning Shield'])
    expect(view.eventLane?.ticks.map((t) => t.t)).toEqual(tl.procs)
    expect(view.eventLane?.ticks).toHaveLength(pull.windfury.procs)
    expect(view.eventLane?.marks).toHaveLength(pull.totems.length)

    const [stacks, mana] = view.charts
    for (const x of stacks.points) expect(x.value).toBeLessThanOrEqual(5)
    expect(mana.points.length).toBeGreaterThan(0)
    for (const x of mana.points) {
      expect(x.value).toBeGreaterThanOrEqual(0)
      expect(x.value).toBeLessThanOrEqual(100)
    }
    // Neither has a gap or a Maelstrom hold at the limits, except the one edges.txt leaves open.
    expect(view.eventLane?.gaps).toEqual([])
    expect(stacks.spans.map((s) => [s.from, s.to])).toEqual(f === 'edges.txt' ? [[42, 50]] : [])
  })

  it('a totem from before the pull is at 0, and says when it went down', () => {
    expect(first('edges.txt').view.eventLane?.marks).toEqual([
      { t: 0, spell: 'Mana Spring Totem', title: 'Mana Spring Totem · 5.0 s before the pull' },
      { t: 0, spell: 'Windfury Totem', title: 'Windfury Totem · 4.0 s before the pull' },
      { t: 2, spell: 'Magma Totem', title: 'Magma Totem · 2.0 s' },
    ])
  })

  it('totem casts and the Maelstrom buff stay out of the Other lane', () => {
    const { view } = first('edges.txt', (tl) => ({
      casts: [...tl.casts, { t: 2, spell: 'Magma Totem' }, { t: 16, spell: 'Maelstrom Ready!' }, { t: 45, spell: 'Frost Shock' }],
    }))
    expect(view.lanes.at(-1)?.marks.map((m) => m.spell)).toEqual(['Frost Shock'])
  })

  it('mana stays at 0 when a cast costs more than the last sample shows', () => {
    const { view } = first('edges.txt', () => ({ mana: [{ t: 1, mana: 100, max: 5000, cost: 300 }] }))
    expect(view.charts[1].points.map((x) => x.value)).toEqual([2, 0])
  })

  it('a gap is shaded only at or over the limit', () => {
    const min = limits['windfury-gap'].min_s
    const gaps = (last: number) =>
      first('sim-enhancement.txt', () => ({ procs: [10, 10 + last, 100, 130, 160] })).view.eventLane!.gaps.map((g) => [g.from, g.to])
    expect(gaps(min)).toEqual([[10, 10 + min]])
    expect(gaps(min - 0.1)).toEqual([])
  })

  it('a Stormstrike hold is FIX from the limit on', () => {
    const min = limits['stormstrike-held'].min_s
    const cd = rules.spec.cooldowns_s.Stormstrike
    const { view } = first('sim-enhancement.txt', () => ({
      casts: [0, cd + min, 2 * (cd + min) - 0.1, 3 * cd + 2 * min - 0.1].map((t) => ({ t, spell: 'Stormstrike' })),
    }))
    // The third was cast on cooldown, so there is no window to draw.
    expect(view.windows.map((w) => [w.tier, w.label])).toEqual([['FIX', '5.0 s'], [undefined, '']])
  })

  it('edges.txt holds count boss time in one life', () => {
    expect(first('edges.txt').view.windows.map((w) => [w.from, w.to, w.tier, w.held])).toEqual([[22, 25, undefined, [[22, 25]]]])
  })

  it('draws, with the pre-pull totems side by side', () => {
    const out = page(first('edges.txt').view)
    expect(out).toContain('ON YOU')
    expect(out).not.toMatch(/NaN|undefined/)
    const xs = [...out.matchAll(/<image [^>]*?x="([\d.]+)"[^>]*><title>[^<]*before the pull/g)].map((m) => Number(m[1]))
    expect(xs).toHaveLength(2)
    expect(xs[1] - xs[0]).toBe(16)
  })

  it('draws the totems of one cast, 1 ms apart, side by side', () => {
    const totems = [20, 20.001, 20.002, 20.003].map((t) => ({ t, spell: 'Magma Totem' }))
    const out = page(first('edges.txt', () => ({ totems })).view)
    const xs = [...out.matchAll(/<image [^>]*?x="([\d.]+)"[^>]*><title>Magma Totem/g)].map((m) => Number(m[1]))
    expect(xs.map((v) => v - xs[0])).toEqual([0, 16, 32, 48])
  })

  it('a pull with no mana sample, totem or proc draws', () => {
    const { view } = first('edges.txt', () => ({ mana: [], totems: [], procs: [], casts: [], auras: [], buffs: [], maelstrom: [{ t: 0, stacks: 0 }] }))
    const out = page(view)
    expect(out).toContain('Totems</text>')
    expect(out).not.toMatch(/NaN|undefined|Infinity/)
  })
})
