import { readFileSync } from 'node:fs'
import { renderToString } from 'preact-render-to-string'
import { describe, expect, it } from 'vitest'
import { buildCard, type Card, type Text } from '../src/card.ts'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { nightOf, nightReport, nightsOf, nightTimelines, toRecords, type PullRecord } from '../src/history.ts'
import { PullCard } from '../src/pull.tsx'
import { buildReview, nightReview } from '../src/review.ts'
import type { OwnPull } from '../src/specs/beast-mastery/report.ts'
import { loadBeastMasteryRules, loadBeastMasterySpec } from './rules.ts'

const rules = loadBeastMasteryRules()
const spec = loadBeastMasterySpec(rules)
const [TRINKET] = rules.spec.trinkets

function review(name: string) {
  const parser = createParser()
  parser.push(readFileSync(`test-logs/beast-mastery/${name}.txt`, 'utf8'))
  const facts = parser.finish()
  const file = buildReview(facts, findPlayer(facts, 'Testhunter-Realm-EU'), spec)
  return { file, night: nightReview(file, nightOf(file.starts[0]), spec) }
}

const sim = review('sim-beast-mastery').night
const simPull = sim.report.pulls[0] as OwnPull

// The cards of a night of the sim's pull, once per edit.
function cards(...edits: ((p: OwnPull) => Partial<OwnPull>)[]): Card[] {
  const pulls = edits.map((edit, i) => ({ ...simPull, ...edit(simPull), pull: i + 1 }))
  const report = { ...sim.report, pulls, builds: pulls.map(() => sim.report.builds[0]) }
  const findings = spec.buildFindings(report, spec.rules)
  return pulls.map(({ pull }) => buildCard({ report, findings, spec, pull, timelines: pulls.map(() => sim.timelines[0]) })!)
}
const article = (c: Card, kind: string) => c.articles.find((a) => a.kind === kind)!
const text = (body: Text[]) => body.flat().map((x) => (typeof x === 'string' ? x : 'spell' in x ? x.spell : x.strong)).join('')
const cells = (c: Card, kind: string) =>
  article(c, kind).table!.rows.map((r) => r.map((x) => ('text' in x ? x.text : x.spells.map((s) => s.name).join(', '))))
// Without the icons: their base64 can spell NaN.
const draw = (c: Card) => renderToString(<PullCard card={c} prefix="" />).replace(/data:[^"]+/g, '')
const [plain] = cards(() => ({}))

describe('the Beast Mastery card', () => {
  it('counts the pet and the hawks in the DPS and the damage share', () => {
    expect(plain.kpis[0]).toEqual({ label: 'DPS while alive', value: '764.3' })
    const share = Object.fromEntries(plain.share.map((s) => [s.ability, Number(s.value.replace('%', ''))]))
    expect(share).toMatchObject({ Pet: 28.8, Hawks: 5.6 })
    expect(Math.abs(Object.values(share).reduce((a, b) => a + b, 0) - 100)).toBeLessThanOrEqual(0.5)
    expect(Object.values(share)).toEqual(Object.values(share).sort((a, b) => b - a))
    expect(plain.share[0].width).toBe(100)
  })

  it('has no bar for a pet or hawks without damage', () => {
    const [c] = cards((p) => ({ pet: { ...p.pet, damage_pct: 0, hawk_damage_pct: 0 } }))
    expect(c.share.map((s) => [s.ability, s.value])).toEqual(Object.entries(simPull.damage_share).map(([a, v]) => [a, `${v.toFixed(1)}%`]))
  })

  it('has the Auto Shot, hawk slot and Serpent Sting tiles, red only with their finding', () => {
    expect(plain.kpis.slice(2)).toEqual([
      { label: 'Auto Shot gaps', icon: 'Auto Shot', value: '0.0', of: ' s/min', bad: false },
      { label: 'Hawk slot unused', icon: 'Summon Hawk', value: '2.7', of: ' s/min', bad: false },
      { label: 'Serpent Sting', icon: 'Serpent Sting', value: '97.1%', bad: false },
    ])
    const [c] = cards(() => ({ boss_s: 60, auto_shot_gaps: [{ from_s: 1, gap_s: 15 }], hawk_idle_s: 30, sting: { down_s: 20, down_affordable_s: 20 } }))
    expect(c.kpis.slice(2).map((k) => k.bad)).toEqual([true, true, true])
  })

  it('shows the real Serpent Sting %, red only when the judged one is low, with no limit line', () => {
    const [unpaid, low] = cards(
      () => ({ boss_s: 100, uptime_pct: { 'Serpent Sting': 60 }, sting: { down_s: 40, down_affordable_s: 10 } }),
      () => ({ boss_s: 100, uptime_pct: { 'Serpent Sting': 60 }, sting: { down_s: 40, down_affordable_s: 30 } }),
    )
    expect(unpaid.uptimes).toEqual([{ aura: 'Serpent Sting', value: '60.0%', width: 60, line: undefined, bad: false }])
    expect(low.uptimes).toMatchObject([{ value: '60.0%', line: undefined, bad: true }])
    expect(draw(low)).not.toContain('meter-line')
    expect(article(low, 'sting-uptime').title).toContain('66.7%')
    expect(text(article(low, 'sting-uptime').body)).toBe(
      'The limit is 80%. It was up 60.0% of the time on the boss; 10.0 s down without the mana for it are not judged.')
  })

  it('lists the five longest Auto Shot gaps, and how many there were', () => {
    const gap = (from_s: number, gap_s: number) => ({ from_s, gap_s })
    const [six, one] = cards(
      () => ({ boss_s: 60, auto_shot_gaps: [gap(1, 4), gap(6, 9), gap(16, 5), gap(22, 6), gap(30, 7), gap(38, 8)] }),
      () => ({ boss_s: 60, auto_shot_gaps: [gap(10, 20)] }),
    )
    expect(cells(six, 'auto-shot-gaps')).toEqual([['6.0 s', '9.0 s'], ['38.0 s', '8.0 s'], ['30.0 s', '7.0 s'], ['22.0 s', '6.0 s'], ['16.0 s', '5.0 s']])
    expect(text(article(six, 'auto-shot-gaps').body)).toBe('6 gaps of 4 s or more on the boss; the 5 longest.')
    expect(text(article(one, 'auto-shot-gaps').body)).toBe('1 gap of 4 s or more on the boss.')
  })

  it('lists each cooldown hold at or over the limit, and whether it was used', () => {
    const hold = (ready_s: number, affordable_s: number, used: boolean) => ({ ready_s, held_s: 60, affordable_s, used })
    const [c] = cards((p) => ({
      cooldown_holds: { 'Bestial Wrath': [hold(0, 19.9, true), hold(130, 20, false)], 'Rapid Fire': [hold(5, 30, false)] },
      casts: { ...p.casts, 'Rapid Fire': 0 },
    }))
    expect(article(c, 'cooldown-held')).toMatchObject({ title: 'Rapid Fire held 30.0 s', icons: ['Bestial Wrath', 'Rapid Fire'] })
    expect(cells(c, 'cooldown-held')).toEqual([
      ['Bestial Wrath', '130.0 s', '20.0 s', 'not again'], ['Rapid Fire', '5.0 s', '30.0 s', 'never'],
    ])
  })

  it('gives the idle seconds with the mana for it, of the boss time', () => {
    const [c] = cards(() => ({ boss_s: 60, hawk_idle_s: 31, aimed_idle_s: { 75: 40, 310: 35 } }))
    expect(text(article(c, 'hawk-idle').body)).toBe('31.0 s off cooldown with the mana for it, of 60.0 s on the boss.')
    expect(text(article(c, 'aimed-idle').body)).toBe('35.0 s off cooldown with 310 mana or more, of 60.0 s on the boss.')
  })

  it('lists each pet death with its killing hit, and the gaps at or over the limit', () => {
    const killing_blow = { source: 'Chillhowl', ability: 'Frost Breath', amount: 900 }
    const [two, one] = cards(
      (p) => ({
        pet: {
          ...p.pet,
          deaths: [{ at_s: 16, back_s: 24, killing_blow }, { at_s: 90, back_s: null, killing_blow: null }],
          idle_gaps: [{ from_s: 30, gap_s: 9.9 }, { from_s: 50, gap_s: 10 }],
        },
      }),
      (p) => ({ pet: { ...p.pet, deaths: [{ at_s: 16, back_s: 24, killing_blow }] } }),
    )
    expect(article(two, 'pet-death').title).toBe('Pet died twice')
    expect(cells(two, 'pet-death')).toEqual([
      ['16.0 s', 'Frost Breath from Chillhowl, 900', '24.0 s'], ['90.0 s', 'no hit in the log', 'not in this pull'],
    ])
    expect(cells(two, 'pet-idle')).toEqual([['50.0 s', '10.0 s']])
    expect(article(one, 'pet-death').title).toBe('Pet died at 16.0 s')
  })

  it('suggests rank 1 Aimed Shot only from 5 s that only its mana covered', () => {
    // 40.1 − 35.1 is a hair under 5 in floating point.
    const [at, under] = cards(() => ({ aimed_idle_s: { 75: 40.1, 310: 35.1 } }), () => ({ aimed_idle_s: { 75: 40, 310: 35.1 } }))
    expect(article(at, 'aimed-mana').title).toBe('2480 mana on 8 top-rank Aimed Shots')
    expect(text(article(at, 'aimed-mana').body)).toBe(
      'Rank 1 costs 75 mana. Aimed Shot was ready for 5.0 s with the mana for rank 1 but not for the top rank.')
    expect(article(under, 'aimed-mana').body).toEqual([])
  })

  it('counts Summon Hawk and Arcane Shot as one entry, and shows the trinket only on a night with a use', () => {
    const casts = (n: number) => (p: OwnPull) => ({ casts: { ...p.casts, [TRINKET]: n }, casts_on_boss: { ...p.casts_on_boss, [TRINKET]: n } })
    const listed = (c: Card) => text(article(c, 'casts-vs-possible').body)
    const shared = 'Summon Hawk + Arcane Shot 20/≤30 · Aimed Shot 22/≤30 · Bestial Wrath 2/≤2 · Rapid Fire 1/≤1 · Blood Fury 2/≤2'
    expect(cards(casts(1), casts(0)).map(listed)).toEqual([`${shared} · ${TRINKET} 1/≤1`, `${shared} · ${TRINKET} 0/≤1`])
    expect(cards(casts(0), casts(0)).map(listed)).toEqual([shared, shared])
  })

  it('has no "Not judged" table', () => {
    expect(plain.facts).toEqual([])
  })

  it('a pull where Serpent Sting was never affordable does not pass it, and skips its score', () => {
    const [c] = cards((p) => ({ uptime_pct: { 'Serpent Sting': 0 }, sting: { down_s: p.boss_s, down_affordable_s: 0 } }))
    expect(plain.passed.map((x) => x.label)).toContain('Low Serpent Sting uptime')
    expect(c.passed.map((x) => x.label)).not.toContain('Low Serpent Sting uptime')
    expect(c.score).toMatchObject({ groups: expect.arrayContaining([expect.objectContaining({ label: 'Serpent Sting', points: '—' })]) })
  })

  it('a pull with no boss time judges nothing', () => {
    const [c] = cards(() => ({ boss_s: 0, sting: { down_s: 0, down_affordable_s: 0 } }))
    expect(c.kpis.slice(2).map((k) => k.value)).toEqual(['—', '—', '—'])
    const labels = c.passed.map((x) => x.label)
    for (const k of ['sting-uptime', 'cooldown-held', 'auto-shot-gaps', 'hawk-idle', 'aimed-idle', 'pet-idle'] as const) {
      expect(labels).not.toContain(rules.spec.findings[k].label)
    }
    expect(draw(c)).not.toMatch(/NaN|undefined|Infinity/)
  })

  it.each(['sim-beast-mastery', 'edges', 'other-build'])('%s shows the same card from History as from the log', (name) => {
    const { file, night } = review(name)
    const records = toRecords(file.report, file.starts, file.zones, { savedAt: '2026-01-01T00:00:00.000Z', commit: 'abc1234' }, file.timelines, spec.id)
    const [stored] = nightsOf(JSON.parse(JSON.stringify(records)) as PullRecord[], file.report.guid)
    const report = nightReport(stored)
    const reopened = { report, findings: spec.buildFindings(report, spec.rules), timelines: nightTimelines(stored), spec }
    expect(stored.records.map((r) => r.spec)).toEqual(report.pulls.map(() => 'beast-mastery'))
    const shown = report.pulls.map(({ pull }) => buildCard({ ...reopened, pull }))
    expect(shown).toEqual(report.pulls.map(({ pull }) => buildCard({ ...night, spec, pull })))
    expect(shown.map((c) => c !== undefined)).toEqual(name === 'other-build' ? [true, false] : [true])
  })
})
