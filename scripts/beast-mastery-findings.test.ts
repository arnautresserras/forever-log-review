import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Report } from '../src/core/shared.ts'
import { buildFindings, findings } from '../src/specs/beast-mastery/findings.ts'
import type { OwnPull } from '../src/specs/beast-mastery/report.ts'
import { loadBeastMasteryRules } from './rules.ts'

const rules = loadBeastMasteryRules()
const limits = rules.spec.findings
const sim = (): Report<OwnPull> => JSON.parse(readFileSync('test-logs/beast-mastery/sim-beast-mastery.oracle.json', 'utf8'))

function edited(edit: (p: OwnPull) => void): Report<OwnPull> {
  const r = sim()
  edit(r.pulls[0])
  return r
}
const fired = (r: Report<OwnPull>) => buildFindings(r, rules).map((f) => f.kind)
const petDeath = { at_s: 10, back_s: null, killing_blow: null }

// Sets the one value each kind judges, on one boss minute, so seconds are the rate.
const set = {
  // All the time down had the mana for it, so the judged uptime is the real one.
  'sting-uptime': (p: OwnPull, v: number) => { p.boss_s = 100; p.sting = { down_s: 100 - v, down_affordable_s: 100 - v } },
  'cooldown-held': (p: OwnPull, v: number) => { p.cooldown_holds['Bestial Wrath'][0].affordable_s = v },
  'auto-shot-gaps': (p: OwnPull, v: number) => { p.boss_s = 60; p.auto_shot_gaps = [{ from_s: 1, gap_s: 5 }, { from_s: 20, gap_s: v - 5 }] },
  'hawk-idle': (p: OwnPull, v: number) => { p.boss_s = 60; p.hawk_idle_s = v },
  'aimed-idle': (p: OwnPull, v: number) => { p.boss_s = 60; p.aimed_idle_s['310'] = v },
  'pet-idle': (p: OwnPull, v: number) => { p.pet.idle_gaps = [{ from_s: 1, gap_s: v }] },
}
type Limited = keyof typeof set
const LIMITED = Object.keys(set) as Limited[]

describe('Beast Mastery findings', () => {
  it('the sim fires INFO kinds only, with the mana its top-rank Aimed Shots cost', () => {
    expect(buildFindings(sim(), rules)).toEqual([
      { kind: 'aimed-mana', tier: 'INFO', pull: 1, count: 8, value: 2480 },
      { kind: 'casts-vs-possible', tier: 'INFO', pull: 1, count: 1 },
    ])
  })

  it.each<[Limited, 'FIX' | 'WATCH', number, number]>([
    ['sting-uptime', 'FIX', 79.9, 80],
    ['cooldown-held', 'FIX', 20, 19.9],
    ['auto-shot-gaps', 'WATCH', 15, 14.9],
    ['hawk-idle', 'WATCH', 30, 29.9],
    ['aimed-idle', 'WATCH', 30, 29.9],
    ['pet-idle', 'WATCH', 10, 9.9],
  ])('%s is %s at %d, not at %d', (kind, tier, at, inside) => {
    const hit = buildFindings(edited((p) => set[kind](p, at)), rules).find((f) => f.kind === kind)
    expect(hit).toEqual({ kind, tier, pull: 1, count: 1, value: at })
    expect(fired(edited((p) => set[kind](p, inside)))).not.toContain(kind)
  })

  it('a held Rapid Fire counts with Bestial Wrath, and the longest is given', () => {
    const r = edited((p) => { set['cooldown-held'](p, 21); p.cooldown_holds['Rapid Fire'][0].affordable_s = 33 })
    expect(buildFindings(r, rules)[0]).toEqual({ kind: 'cooldown-held', tier: 'FIX', pull: 1, count: 2, value: 33 })
  })

  it('a hold without the mana for it does not fire', () => {
    expect(fired(edited((p) => { p.cooldown_holds['Bestial Wrath'][0].held_s = 60 }))).not.toContain('cooldown-held')
  })

  it('one pet death fires, and every one counts', () => {
    expect(fired(edited((p) => { p.pet.deaths = [petDeath] }))).toContain('pet-death')
    const r = edited((p) => { p.pet.deaths = [petDeath, { ...petDeath, at_s: 50 }] })
    expect(buildFindings(r, rules)[0]).toEqual({ kind: 'pet-death', tier: 'FIX', pull: 1, count: 2 })
  })

  it('Serpent Sting is judged without the time down that the mana did not cover', () => {
    const down = (down_s: number, down_affordable_s: number) => fired(edited((p) => { p.boss_s = 100; p.sting = { down_s, down_affordable_s } }))
    expect(down(50, 5)).not.toContain('sting-uptime')
    expect(down(50, 40)).toContain('sting-uptime')
    // Never up and never affordable: no judged time.
    expect(down(100, 0)).not.toContain('sting-uptime')
  })

  it('with no top-rank Aimed Shot, no mana is listed', () => {
    expect(fired(edited((p) => { p.aimed = { top: 0, low: 14, top_mana: 0 } }))).not.toContain('aimed-mana')
  })

  it('with no boss time, no rate, uptime or hold kind fires', () => {
    const r = edited((p) => {
      for (const kind of LIMITED) set[kind](p, kind === 'sting-uptime' ? 0 : 99)
      p.boss_s = 0
    })
    expect(fired(r)).toEqual(['aimed-mana'])
  })

  it('casts vs possible counts Summon Hawk and Arcane Shot over one slot', () => {
    const def = findings['casts-vs-possible']
    const limit = limits['casts-vs-possible']
    expect(def.evidence(sim().pulls, limit, rules)).toBe('20 of ≤30')
    expect(def.trend.of(sim().pulls[0], limit, rules)).toBeCloseTo((20 / 30) * 100)
  })

  it('evidence names the worst pull, and reads on a pull with nothing to show', () => {
    const worst = (kind: Limited) => {
      const p = sim().pulls[0]
      set[kind](p, kind === 'sting-uptime' ? 40 : 61)
      return findings[kind].evidence([p, { ...sim().pulls[0], pull: 2 }], limits[kind] as never, rules)
    }
    expect(LIMITED.map(worst)).toEqual([
      'lowest 40.0% (pull 1)', '1 hold; longest 61.0 s (pull 1)', 'worst 61.0 s per minute (pull 1)',
      'worst 61.0 s per minute (pull 1)', 'worst 61.0 s per minute (pull 1)', '1 gap; longest 61.0 s (pull 1)',
    ])
    const none = { ...sim().pulls[0], boss_s: 0 }
    expect(LIMITED.map((kind) => findings[kind].evidence([none], limits[kind] as never, rules))).toEqual([
      '—', 'no long holds', '—', '—', '—', 'no long gaps',
    ])
  })

  it('lists the kinds in the rules\' order', () => {
    expect(Object.keys(findings)).toEqual(Object.keys(limits))
  })

  it('no rank the sim casts is below top rank, and Aimed Shot rank 2 is', () => {
    const r = edited((p) => { p.cast_ids!['Aimed Shot']['20900'] = 1 })
    expect(buildFindings(r, rules).find((f) => f.kind === 'low-rank')).toMatchObject({ tier: 'FIX', count: 1 })
  })
})
