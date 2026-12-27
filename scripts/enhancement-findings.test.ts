import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Report } from '../src/core/shared.ts'
import { buildFindings, findings } from '../src/specs/enhancement/findings.ts'
import type { OwnPull } from '../src/specs/enhancement/report.ts'
import { loadEnhancementRules } from './rules.ts'

const rules = loadEnhancementRules()
const limits = rules.spec.findings
const sim = (): Report<OwnPull> => JSON.parse(readFileSync('test-logs/enhancement/sim-enhancement.oracle.json', 'utf8'))
const OWN = ['stormstrike-held', 'maelstrom-held', 'flame-shock-uptime', 'shock-idle', 'windfury-gap'] as const
type Own = (typeof OWN)[number]

function edited(edit: (p: OwnPull) => void): Report<OwnPull> {
  const r = sim()
  edit(r.pulls[0])
  return r
}
const fired = (r: Report<OwnPull>) => buildFindings(r, rules).map((f) => f.kind)

// Sets the one value each kind judges.
const set: Record<Own, (p: OwnPull, v: number) => void> = {
  'stormstrike-held': (p, v) => { p.stormstrike_holds[0].held_s = v },
  'maelstrom-held': (p, v) => { p.maelstrom_holds[0].held_s = v },
  'flame-shock-uptime': (p, v) => { p.uptime_pct['Flame Shock'] = v },
  // One boss minute, so the idle seconds are the rate.
  'shock-idle': (p, v) => { p.boss_s = 60; p.shock_idle_s[limits['shock-idle'].min_mana_pct] = v },
  'windfury-gap': (p, v) => { p.windfury.longest_gap_s = v },
}

describe('Enhancement findings', () => {
  it('the sim fires none of the five Enhancement kinds, and no FIX or WATCH', () => {
    expect(buildFindings(sim(), rules)).toEqual([{ kind: 'casts-vs-possible', tier: 'INFO', pull: 1, count: 1 }])
  })

  it.each<[Own, 'FIX' | 'WATCH', number, number]>([
    ['stormstrike-held', 'FIX', 10, 9.9],
    ['maelstrom-held', 'FIX', 8, 7.9],
    ['flame-shock-uptime', 'FIX', 69.9, 70],
    ['shock-idle', 'WATCH', 15, 14.9],
    ['windfury-gap', 'WATCH', 60, 59.9],
  ])('%s is %s from %d on, not at %d', (kind, tier, at, inside) => {
    const hit = buildFindings(edited((p) => set[kind](p, at)), rules).find((f) => f.kind === kind)
    expect(hit).toEqual({ kind, tier, pull: 1, count: 1, value: at })
    expect(fired(edited((p) => set[kind](p, inside)))).not.toContain(kind)
  })

  it('counts every long hold and gives the longest', () => {
    const r = edited((p) => { p.stormstrike_holds[0].held_s = 11; p.stormstrike_holds[1].held_s = 14 })
    expect(buildFindings(r, rules)[0]).toEqual({ kind: 'stormstrike-held', tier: 'FIX', pull: 1, count: 2, value: 14 })
  })

  it('with no boss time, the uptime, idle and gap kinds do not fire', () => {
    const r = edited((p) => {
      for (const kind of ['flame-shock-uptime', 'shock-idle', 'windfury-gap'] as const) set[kind](p, kind === 'flame-shock-uptime' ? 0 : 99)
      p.boss_s = 0
    })
    expect(fired(r)).toEqual([])
  })

  it('evidence names the worst pull, and reads on a pull with nothing to show', () => {
    const worst = sim().pulls[0]
    const text = (pulls: OwnPull[]) => OWN.map((k) => findings[k].evidence(pulls, limits[k] as never, rules))
    for (const kind of OWN) set[kind](worst, kind === 'flame-shock-uptime' ? 40 : 61)
    expect(text([worst, { ...sim().pulls[0], pull: 2 }])).toEqual([
      '1 hold; longest 61.0 s (pull 1)', '1 hold; longest 61.0 s (pull 1)', 'lowest 40.0% (pull 1)',
      'worst 61.0 s per minute (pull 1)', 'longest 61.0 s (pull 1)',
    ])
    expect(text([{ ...worst, boss_s: 0, stormstrike_holds: [], maelstrom_holds: [] }])).toEqual(['no holds', 'no holds', '—', '—', '—'])
  })

  it('lists the kinds in the rules\' order', () => {
    expect(Object.keys(findings)).toEqual(Object.keys(limits))
  })

  it('shock idle is judged at a mana level the report measures', () => {
    expect(rules.spec.shocks.idle_mana_pcts).toContain(limits['shock-idle'].min_mana_pct)
  })

  it('top_rank lists every spell the sim casts, at the IDs it casts', () => {
    const cast = Object.entries(sim().pulls[0].cast_ids ?? {}).map(([name, ids]) => [name, Object.keys(ids).map(Number)])
    expect(rules.spec.top_rank).toEqual(Object.fromEntries(cast))
  })
})
