import { readdirSync, readFileSync } from 'node:fs'
import { renderToString } from 'preact-render-to-string'
import { describe, expect, it } from 'vitest'
import { buildCard } from '../src/card.ts'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { nightOf } from '../src/history.ts'
import { PullCard } from '../src/pull.tsx'
import { buildReview, nightReview } from '../src/review.ts'
import { buildReport, type OwnPull } from '../src/specs/beast-mastery/report.ts'
import { cooldownHolds, petGaps, buildTimelines, timelineKeys, type Timeline } from '../src/specs/beast-mastery/timeline.ts'
import { timelineContent } from '../src/specs/beast-mastery/timeline-view.ts'
import type { Spec } from '../src/specs/spec.ts'
import { timelineView, type Lane, type TimelineView } from '../src/timeline.ts'
import { loadBeastMasteryRules, loadEnhancementSpec } from './rules.ts'
import { checkBeastMasteryTimelines } from './timeline-check.ts'

const DIR = 'test-logs/beast-mastery'
const SIM = 'sim-beast-mastery.txt'
const EDGES = 'edges.txt'
const rules = loadBeastMasteryRules()
const limits = rules.spec.findings
const logs = readdirSync(DIR).filter((f) => f.endsWith('.txt')).sort()
const shaman = loadEnhancementSpec()
// The hunter has no card until plan 014 T09: the shared view only reads its new-life wording.
const spec = { ...shaman, rules, timeline: timelineContent } as unknown as Spec

function parse(path: string, player: string) {
  const parser = createParser()
  parser.push(readFileSync(path, 'utf8'))
  const facts = parser.finish()
  return { facts, guid: findPlayer(facts, player) }
}

function review(f: string) {
  const { facts, guid } = parse(`${DIR}/${f}`, 'Testhunter-Realm-EU')
  return { report: buildReport(facts, guid, rules), timelines: buildTimelines(facts, guid, rules) }
}

// The first pull of a log, its timeline and report changed.
function first(f: string, edit: Partial<Timeline> = {}, pullEdit: Partial<OwnPull> = {}) {
  const { report, timelines } = review(f)
  const pull = { ...(report.pulls[0] as OwnPull), ...pullEdit }
  const tl = { ...(timelines[0] as Timeline), ...edit }
  return { pull, tl, view: timelineView(pull, tl, spec) }
}

const lane = (view: TimelineView, name: string) => view.lanes.find((l) => l.name === name) as Lane
const titled = (view: TimelineView) => view.charts[0].points.filter((p) => p.title)

// The view drawn on another spec's card.
function page(timeline: TimelineView): string {
  const { facts, guid } = parse('test-logs/enhancement/edges.txt', 'Testshaman-Realm-EU')
  const file = buildReview(facts, guid, shaman)
  const card = buildCard({ ...nightReview(file, nightOf(file.starts[0]), shaman), spec: shaman, pull: 1 })!
  return renderToString(<PullCard card={{ ...card, timeline }} prefix="" />)
}

describe('Beast Mastery timeline primitives', () => {
  it.each(logs)('%s agree with the report', (f) => {
    const { report, timelines } = review(f)
    expect(checkBeastMasteryTimelines(report, timelines, rules)).toEqual([])
    for (const tl of timelines) if (tl) expect(Object.keys(tl).sort()).toEqual([...timelineKeys, 'adds', 'alive'].sort())
  })

  it('no unit, name or GUID is stored', () => {
    for (const f of logs) expect(JSON.stringify(review(f).timelines)).not.toMatch(/Testhunter|Testcat|Player-|Pet-|Creature-/)
  })

  it('other-build.txt has a timeline for the Beast Mastery pull only', () => {
    expect(review('other-build.txt').timelines.map((tl) => tl !== undefined)).toEqual([true, false])
  })

  it('the sim has both Bestial Wraths, which are on the pet', () => {
    const { tl } = first(SIM)
    expect(tl.buffs.filter((b) => b.aura === 'Bestial Wrath')).toEqual([
      { aura: 'Bestial Wrath', from: 5.16, to: 23.16 }, { aura: 'Bestial Wrath', from: 139.09, to: 157.09 },
    ])
    expect(tl.hawks.length).toBeGreaterThan(0)
  })

  it('edges.txt keeps what came before the pull', () => {
    const { tl } = first(EDGES)
    // Trueshot Aura was up when the log began, the aspect and the mage's mark went up before the pull.
    expect(tl.buffs.filter((b) => b.aura !== 'Rapid Fire')).toEqual([
      { aura: 'Trueshot Aura', from: 0, to: 100 }, { aura: 'Aspect of the Hawk', from: 0, to: 55 },
    ])
    expect(tl.auras).toEqual([{ aura: 'Serpent Sting', from: 2, to: 17 }, { aura: "Hunter's Mark", from: 0, to: 40 }])
    // One sample from before it, and only one.
    expect(tl.mana.filter((s) => s.t < 0)).toEqual([{ t: -97, mana: 5000, max: expect.any(Number), cost: 206 }])
    expect(tl.pet_lives).toEqual([{ from: 0, to: 16, died: true }, { from: 24, to: 50, died: false }])
    expect(tl.hawks).toEqual([3.5])
  })

  it('a broken timeline is named by pull and key', () => {
    const keys = (f: string, edit: (tl: Timeline) => Partial<Timeline>) => {
      const { report, timelines } = review(f)
      return checkBeastMasteryTimelines(report, timelines.map((tl) => tl && { ...tl, ...edit(tl) }), rules).join('\n')
    }
    expect(keys(EDGES, (tl) => ({ casts: tl.casts.filter((c) => c.spell !== 'Auto Shot') }))).toMatch(/pull 1 casts\.Auto Shot.*\n(.*\n)*pull 1 auto_shot_gaps/)
    const noMana = keys(EDGES, () => ({ mana: [] }))
    expect(noMana).toMatch(/cooldown_holds\.Rapid Fire\[0\]\.affordable_s/)
    expect(noMana).toMatch(/sting\.down_affordable_s/)
    expect(noMana).toMatch(/pull 1 mana/)
    // The sample from before the pull decides what was affordable at its start.
    expect(keys(EDGES, (tl) => ({ mana: tl.mana.filter((s) => s.t >= 0) }))).toMatch(/affordable_s/)
    const noAuras = keys(EDGES, () => ({ auras: [], buffs: [] }))
    for (const key of ['sting.down_s', 'support.hunters_mark_pct', 'support.trueshot_pct', 'support.aspects.Aspect of the Hawk']) expect(noAuras).toContain(key)
    expect(keys(EDGES, () => ({ pet_lives: [] }))).toMatch(/pet\.idle_gaps.*\n.*pet\.deaths/)
    expect(keys(EDGES, () => ({ pet_acts: [] }))).toMatch(/pet\.idle_gaps/)
    expect(keys(EDGES, () => ({ alive: [[0, 1]] }))).toMatch(/alive_segments/)
  })
})

describe('Beast Mastery timeline view', () => {
  it.each([SIM, EDGES])('%s has the lanes, rows and one mana point per item', (f) => {
    const { pull, view } = first(f)
    expect(view.lanes.map((l) => [l.name, l.kind])).toEqual([
      ['Auto Shot', 'tall'], ['Aimed Shot', 'line'], ['Serpent Sting', 'line'], ['Hawk / Arcane', 'icons'],
      ['Bestial Wrath', 'line'], ['Rapid Fire', 'line'], ['Other', 'icons'],
    ])
    expect(view.auras.map((a) => a.aura)).toEqual(['Serpent Sting', "Hunter's Mark"])
    expect(view.selfAuras?.map((a) => a.aura)).toEqual(['Bestial Wrath', 'Rapid Fire', 'Blood Fury', 'Trueshot Aura', 'Aspect of the Hawk'])

    // Every cast is on one lane, or on the mana chart.
    const cast = Object.values(pull.casts).reduce((a, b) => a + b, 0)
    expect(view.lanes.reduce((n, l) => n + l.marks.length, 0) + pull.mana_items.length).toBe(cast)
    const slot = lane(view, 'Hawk / Arcane').marks.map((m) => m.spell)
    expect(slot.filter((s) => s === 'Arcane Shot')).toHaveLength(pull.casts['Arcane Shot'])
    expect(slot.filter((s) => s === 'Summon Hawk')).toHaveLength(pull.casts['Summon Hawk'])

    expect(titled(view).map((p) => p.title!.split(' · ')[0])).toEqual(pull.mana_items.map((x) => x.spell))
    for (const p of view.charts[0].points) {
      expect(p.t).toBeGreaterThanOrEqual(0)
      expect(p.value).toBeGreaterThanOrEqual(0)
      expect(p.value).toBeLessThanOrEqual(100)
    }
  })

  it('two samples of one moment give an item one point, and mana stays at 0 when a cast costs more than the last sample shows', () => {
    const { view } = first(EDGES, {
      casts: [{ t: 5, spell: 'Dark Rune' }],
      mana: [{ t: -3, mana: 4000, max: 5000, cost: 0 }, { t: 5, mana: 100, max: 5000, cost: 300 }, { t: 5, mana: 100, max: 5000, cost: 300 }],
    })
    expect(view.charts[0].points.map((p) => p.value)).toEqual([2, 0, 2, 0, 0])
    expect(titled(view)).toEqual([{ t: 5, value: 0, title: 'Dark Rune · 5.0 s · at 0.0% mana' }])
    expect(lane(view, 'Other').marks).toEqual([])
  })

  it('Bestial Wrath says it is on the pet', () => {
    const [wrath, rapid] = first(SIM).view.selfAuras!
    expect(wrath.spans[0].title).toBe('Bestial Wrath on the pet 5.2–23.2 s')
    expect(rapid.spans[0].title).toMatch(/^Rapid Fire \d/)
  })

  it('a hold is FIX from the limit on, by its affordable time', () => {
    const min = limits['cooldown-held'].min_s
    const cd = rules.spec.cooldowns_s['Rapid Fire']
    // Cast at 0, ready at `cd`, with the mana for it over the last `paid` seconds of a 40 s hold.
    const hold = (paid: number) => {
      const end = cd + 40
      const { view } = first(SIM, {
        alive: [[0, end]],
        casts: [{ t: 0, spell: 'Rapid Fire' }, { t: end, spell: 'Rapid Fire' }],
        mana: [{ t: 0, mana: 0, max: 5000, cost: 0 }, { t: end - paid, mana: 5000, max: 5000, cost: 0 }],
      }, { duration_s: end })
      return lane(view, 'Rapid Fire').shaded!
    }
    expect(hold(min)).toEqual([{
      from: cd, to: cd + 40, tier: 'FIX', held: [[cd + 40 - min, cd + 40]],
      title: `Rapid Fire ready ${cd}.0 s, cast ${cd + 40}.0 s · held 40.0 s, ${min}.0 s of it with the mana`,
    }])
    expect(hold(min - 0.1).map((h) => h.tier)).toEqual([undefined])
  })

  it('a hold starts when the cast before the pull was ready, and one to the end says so', () => {
    const { pull, tl, view } = first(EDGES)
    expect(lane(view, 'Bestial Wrath').shaded!.map((h) => [h.from, h.to, h.tier])).toEqual([[23, 46, undefined]])
    const never = { ...tl, casts: tl.casts.filter((c) => c.spell !== 'Bestial Wrath') }
    expect(cooldownHolds(never, pull, 'Bestial Wrath', rules.spec).map((h) => [h.from, h.to, h.used])).toEqual([[23, 100, false]])
    expect(lane(timelineView(pull, never, spec), 'Bestial Wrath').shaded![0].title).toContain('not cast after')
  })

  it('Auto Shot gaps are WATCH only when the finding fires', () => {
    const { pull, tl, view } = first(EDGES)
    const gaps = (v: TimelineView) => lane(v, 'Auto Shot').shaded!.map((g) => [g.from, g.to, g.tier])
    // 10 s of gaps in 69 s is under the limit.
    expect(gaps(view)).toEqual([[7, 13, undefined], [38, 42, undefined]])
    expect(view.legend.some((l) => l.class === 'watch')).toBe(false)
    const auto_shot_gaps = [{ from_s: 7, gap_s: (limits['auto-shot-gaps'].min_s_per_min * pull.boss_s) / 60 }]
    const fired = first(EDGES, {}, { auto_shot_gaps }).view
    expect(gaps(fired)).toEqual([[7, 13, 'WATCH'], [38, 42, 'WATCH']])
    expect(fired.legend.some((l) => l.class === 'watch')).toBe(true)
    // A shot 0.1 s earlier leaves 3.9 s, under the 4 s a gap needs.
    const short = { ...tl, casts: tl.casts.map((c) => (c.t === 42 ? { ...c, t: 41.9 } : c)) }
    expect(gaps(timelineView(pull, short, spec))).toEqual([[7, 13, undefined]])
  })

  it('the pet lane has each hawk and each death with its killing hit', () => {
    const { pull, view } = first(EDGES)
    expect(view.eventLane?.marks).toEqual([
      { t: 3.5, spell: 'Summon Hawk', title: 'Hawk arrives · 3.5 s' },
      { t: 16, spell: 'Death', title: 'Pet died · 16.0 s · Frost Breath from Chillhowl, 900' },
    ])
    const died = (killing_blow: OwnPull['pet']['deaths'][number]['killing_blow']) =>
      first(EDGES, { hawks: [] }, { pet: { ...pull.pet, deaths: [{ at_s: 16, back_s: null, killing_blow }] } }).view.eventLane!.marks[0].title
    expect(died({ source: null, ability: 'Melee', amount: 5 })).toBe('Pet died · 16.0 s · Melee, 5')
    expect(died(null)).toBe('Pet died · 16.0 s · no hit in the log')
  })

  it('a pet gap is shaded only at or over the limit', () => {
    const min = limits['pet-idle'].min_s
    const gaps = (s: number) => {
      const { tl, view } = first(SIM, { pet_lives: [{ from: 20, to: 24 + s, died: false }], pet_acts: [22, 22 + s] })
      expect(petGaps(tl, rules.spec.pet.min_idle_s)).toHaveLength(1)
      return view.eventLane!.gaps.map((g) => [g.from, g.to])
    }
    expect(gaps(min)).toEqual([[22, 22 + min]])
    expect(gaps(min - 0.1)).toEqual([])
  })

  it.each([SIM, EDGES])('%s draws', (f) => {
    const out = page(first(f).view)
    expect(out).toContain('Hawk / Arcane</text>')
    expect(out).toContain('ON YOU')
    expect(out).not.toMatch(/NaN|undefined|Infinity/)
  })

  it('draws a hold in its own lane, its affordable part filled when it is FIX', () => {
    const shaded = lane(first(EDGES).view, 'Bestial Wrath').shaded!
    const { view } = first(EDGES)
    lane(view, 'Bestial Wrath').shaded = [{ ...shaded[0], tier: 'FIX' }]
    const out = page(view)
    expect(out).toMatch(/<g class="tl-window fix"><title>Bestial Wrath ready 23\.0 s[^<]*<\/title><rect class="tl-ready"[^>]*><\/rect><rect class="tl-held"/)
    expect(page(first(EDGES).view)).not.toContain('tl-held')
  })

  it('a pull with no mana sample, pet, hawk or Auto Shot draws', () => {
    const { pull } = first(EDGES)
    const { view } = first(EDGES, { casts: [], auras: [], buffs: [], mana: [], pet_lives: [], pet_acts: [], hawks: [] }, {
      casts: {}, auto_shot_gaps: [], pet: { ...pull.pet, deaths: [], idle_gaps: [] },
      cooldown_holds: { 'Bestial Wrath': [], 'Rapid Fire': [] }, mana: { min_pct: null, end_pct: null }, mana_items: [],
    })
    const out = page(view)
    expect(out).toContain('Pet</text>')
    expect(out).not.toMatch(/NaN|undefined|Infinity/)
  })
})
