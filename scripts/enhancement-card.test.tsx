import { readFileSync } from 'node:fs'
import { renderToString } from 'preact-render-to-string'
import { describe, expect, it } from 'vitest'
import { buildCard, type Card, type CardScore } from '../src/card.ts'
import { createParser, findPlayer } from '../src/core/parse.ts'
import { nightOf, nightReport, nightsOf, nightTimelines, toRecords, type PullRecord } from '../src/history.ts'
import { PullCard } from '../src/pull.tsx'
import { buildReview, nightReview } from '../src/review.ts'
import type { OwnPull } from '../src/specs/enhancement/report.ts'
import { loadEnhancementRules, loadEnhancementSpec } from './rules.ts'

const rules = loadEnhancementRules()
const spec = loadEnhancementSpec(rules)

function review(name: string) {
  const parser = createParser()
  parser.push(readFileSync(`test-logs/enhancement/${name}.txt`, 'utf8'))
  const facts = parser.finish()
  const file = buildReview(facts, findPlayer(facts, 'Testshaman-Realm-EU'), spec)
  return { file, night: nightReview(file, nightOf(file.starts[0]), spec) }
}

const sim = review('sim-enhancement').night
const simPull = sim.report.pulls[0] as OwnPull

// The cards of a night of the sim's pull, once per edit.
function cards(...edits: ((p: OwnPull) => Partial<OwnPull>)[]): Card[] {
  const pulls = edits.map((edit, i) => ({ ...simPull, ...edit(simPull), pull: i + 1 }))
  const report = { ...sim.report, pulls, builds: pulls.map(() => sim.report.builds[0]) }
  const findings = spec.buildFindings(report, spec.rules)
  return pulls.map(({ pull }) => buildCard({ report, findings, spec, pull, timelines: pulls.map(() => sim.timelines[0]) })!)
}
const article = (c: Card, kind: string) => c.articles.find((a) => a.kind === kind)!
const texts = (c: Card, kind: string) => article(c, kind).table!.rows.map((r) => r.map((x) => ('text' in x ? x.text : '')))
const facts = (c: Card, title: string) => Object.fromEntries((c.facts.find((g) => g.title === title)?.rows ?? []).map((r) => [r.label, r.value]))
const [plain] = cards(() => ({}))

describe('the Enhancement card', () => {
  it('has the Stormstrike and Maelstrom tiles', () => {
    expect(plain.kpis.slice(2)).toEqual([
      { label: 'Stormstrike casts', icon: 'Stormstrike', value: '19', of: ' / ≤23' },
      { label: 'Mean Maelstrom hold', icon: 'Maelstrom', value: '0.6 s' },
    ])
  })

  it('lists the holds at or over the limit only, and whether Lightning Bolt spent the Maelstrom', () => {
    const [c] = cards(() => ({
      stormstrike_holds: [{ ready_s: 8, held_s: 9.9 }, { ready_s: 20, held_s: 10 }, { ready_s: 40, held_s: 14.5 }],
      maelstrom_holds: [{ from_s: -2, held_s: 8, used: true }, { from_s: 30, held_s: 7.9, used: true }, { from_s: 60, held_s: 9.5, used: false }],
    }))
    expect(article(c, 'stormstrike-held').title).toBe('Stormstrike held 14.5 s')
    expect(texts(c, 'stormstrike-held')).toEqual([['20.0 s', '10.0 s'], ['40.0 s', '14.5 s']])
    expect(texts(c, 'maelstrom-held')).toEqual([['before the pull', '8.0 s', 'yes'], ['60.0 s', '9.5 s', 'no']])
  })

  it('has an article for each finding of its own', () => {
    const [c] = cards(() => ({
      uptime_pct: { 'Flame Shock': 41.2 },
      shock_idle_s: { 10: 90, 20: 90, 30: 90, 40: 90 },
      windfury: { procs: 1, longest_gap_s: 75 },
    }))
    expect(article(c, 'flame-shock-uptime').title).toBe('Low Flame Shock uptime: 41.2%')
    expect(article(c, 'shock-idle').body).toEqual([['90.0 s off cooldown at 30% mana or more, of 181.3 s on the boss.']])
    expect(article(c, 'windfury-gap').title).toBe('No Windfury Totem proc for 75.0 s')
    expect(c.uptimes).toMatchObject([{ aura: 'Flame Shock', line: rules.spec.findings['flame-shock-uptime'].min_pct, bad: true }])
  })

  it('shows mana, totems, buffs and casts without judging them', () => {
    expect(facts(plain, 'Casts on the boss')).toMatchObject({ Stormstrike: '19 / ≤23', Shocks: '18 / ≤31', 'Fire Nova': '8 / ≤31' })
    expect(facts(plain, 'Casts in the whole pull')).toEqual({ 'Fire Nova': '8' })
    expect(facts(plain, 'Mana')).toEqual({ Lowest: '0.0%', 'At the end': expect.stringMatching(/^\d+\.\d%$/) })
    expect(facts(plain, 'Totems')).toMatchObject({ 'Magma Totem': '3', 'Windfury Totem': '1' })
    expect(facts(plain, 'Buffs on you')).toMatchObject({ Flurry: '75.5%' })
  })

  it('shows no mana below 0%, and "—" when it is not known', () => {
    const [below, unknown] = cards(() => ({ mana: { min_pct: -2.9, end_pct: -1.2 } }), () => ({ mana: { min_pct: null, end_pct: null } }))
    expect(facts(below, 'Mana')).toEqual({ Lowest: '0.0%', 'At the end': '0.0%' })
    expect(facts(unknown, 'Mana')).toEqual({ Lowest: '—', 'At the end': '—' })
  })

  it('shows a trinket only on a night with a use', () => {
    const [breadth, snout] = rules.spec.trinkets
    const none = { [breadth]: 0, [snout]: 0 }
    const night = cards(
      (p) => ({ casts: { ...p.casts, ...none, [breadth]: 1 }, casts_on_boss: { ...p.casts_on_boss, ...none, [breadth]: 1 } }),
      (p) => ({ casts: { ...p.casts, ...none }, casts_on_boss: { ...p.casts_on_boss, ...none } }),
    )
    expect(night.map((c) => facts(c, 'Casts on the boss')[breadth])).toEqual(['1 / ≤1', '0 / ≤1'])
    for (const c of night) {
      expect(facts(c, 'Casts on the boss')).not.toHaveProperty([snout])
      const listed = JSON.stringify(article(c, 'casts-vs-possible').body)
      expect(listed).toContain(breadth)
      expect(listed).not.toContain(snout)
    }
  })

  it('a pull with no Maelstrom shows the group as skipped', () => {
    const [c] = cards(() => ({ maelstrom_holds: [] }))
    const group = (c.score as Extract<CardScore, { groups: unknown }>).groups.find((g) => g.label === 'Maelstrom')
    expect(group).toMatchObject({ points: '—', of: undefined, pct: undefined, band: undefined, items: [{ value: 'Never ready', points: '—', of: undefined }] })
    expect(c.kpis.at(-1)?.value).toBe('—')
    expect(renderToString(<PullCard card={c} prefix="" />)).not.toMatch(/NaN|undefined|Infinity/)
  })

  it('a pull with no boss time judges nothing', () => {
    const [c] = cards(() => ({ boss_s: 0, stormstrike_holds: [], maelstrom_holds: [], windfury: { procs: 0, longest_gap_s: 0 } }))
    expect(c.passed.map((p) => p.label)).not.toContain('Stormstrike held')
    expect(facts(c, 'Casts on the boss').Stormstrike).toBe('19')
    expect(renderToString(<PullCard card={c} prefix="" />)).not.toMatch(/NaN|undefined|Infinity/)
  })

  it('a return to life reads as resurrected, not as a battle-rez', () => {
    const deaths = [{ at_s: 100, killing_blow: null, recap: [] }]
    const [c] = cards((p) => ({ alive_segments: [[0, 100], [110, p.duration_s]], deaths }))
    expect(c.outcome).toContain('died at 100.0 s, resurrected, alive')
    const timelines = [{ ...sim.timelines[0], alive: [[0, 100], [110, simPull.duration_s]] }]
    const marked = buildCard({ report: { ...sim.report, pulls: [{ ...simPull, deaths }] }, findings: [], spec, pull: 1, timelines })!
    expect(marked.timeline.markers.map((m) => m.label)).toEqual(['Died 100.0 s', 'Resurrected ≈110.0 s'])
  })

  it.each(['sim-enhancement', 'edges', 'other-build'])('%s shows the same card from History as from the log', (name) => {
    const { file, night } = review(name)
    const records = toRecords(file.report, file.starts, file.zones, { savedAt: '2026-01-01T00:00:00.000Z', commit: 'abc1234' }, file.timelines, spec.id)
    const [stored] = nightsOf(JSON.parse(JSON.stringify(records)) as PullRecord[], file.report.guid)
    const report = nightReport(stored)
    const reopened = { report, findings: spec.buildFindings(report, spec.rules), timelines: nightTimelines(stored), spec }
    expect(stored.records.map((r) => r.spec)).toEqual(report.pulls.map(() => 'enhancement'))
    const shown = report.pulls.map(({ pull }) => buildCard({ ...reopened, pull }))
    expect(shown).toEqual(report.pulls.map(({ pull }) => buildCard({ ...night, spec, pull })))
    expect(shown.map((c) => c !== undefined)).toEqual(name === 'other-build' ? [true, false] : [true])
  })
})
