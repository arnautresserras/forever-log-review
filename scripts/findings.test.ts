import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildFindings, findings } from '../src/specs/deep-sub/findings.ts'
import type { Report } from '../src/specs/deep-sub/report.ts'
import { loadRules } from './rules.ts'

const rules = loadRules()
const oracle = (name: string): Report => JSON.parse(readFileSync(`test-logs/${name}.oracle.json`, 'utf8'))
const pairs = (r: Report) => buildFindings(r, rules).map((f) => [f.pull, f.kind])
const one = (r: Report, kind: string) => buildFindings(r, rules).find((f) => f.kind === kind)

// Derived by hand from each committed oracle output and the thresholds in rules.json. The synthetic
// logs cast placeholder or low-rank IDs (Death Mark 1000001, Garrote 703), so low-rank fires on
// every log with casts.
const expected: Record<string, [number, string][]> = {
  // Energy capped for 1 s of 28 s on the boss; Death Mark held 6 s of a 12 s wait; no Rupture.
  'add-swap': [[1, 'dm-wait'], [1, 'bleed-uptime'], [1, 'casts-vs-possible'], [1, 'low-rank'], [1, 'add-time']],
  basic: [[1, 'energy-capped'], [1, 'bleed-uptime'], [1, 'casts-vs-possible'], [1, 'low-rank']],
  'battle-rez': [[1, 'tank-hit-while-tank-alive'], [1, 'energy-capped'], [1, 'bleed-uptime'], [1, 'casts-vs-possible'], [1, 'low-rank']],
  'cp-carry': [
    [1, 'rupture-while-dm-ready'], [1, 'energy-capped'], [1, 'bleed-uptime'], [1, 'wasted-cp'], [1, 'casts-vs-possible'], [1, 'low-rank'],
  ],
  'deadly-drops': [
    [1, 'late-first-dm'], [1, 'deadly-drop-in-melee'], [1, 'energy-capped'], [1, 'bleed-uptime'], [1, 'casts-vs-possible'], [1, 'low-rank'],
  ],
  'deadly-never': [[1, 'bleed-uptime'], [1, 'casts-vs-possible'], [1, 'low-rank']],
  'dm-ready-cp': [
    [1, 'dm-wait'], [1, 'rupture-while-dm-ready'], [1, 'bleed-uptime'], [1, 'dm-wait-near'], [1, 'casts-vs-possible'], [1, 'low-rank'],
  ],
  'early-death': [
    [1, 'late-first-dm'], [1, 'avoidable-death'], [1, 'energy-capped'], [1, 'bleed-uptime'], [1, 'casts-vs-possible'], [1, 'low-rank'],
  ],
  // Energy capped for 1.5 s of the 20 s in which abilities cost energy.
  'free-casts': [[1, 'late-first-dm'], [1, 'energy-capped'], [1, 'bleed-uptime'], [1, 'casts-vs-possible'], [1, 'low-rank']],
  'ground-effect': [
    [1, 'late-first-dm'], [1, 'avoidable-death'], [1, 'avoidable-hits'], [1, 'bleed-uptime'], [1, 'casts-vs-possible'],
  ],
  'no-death': [
    [1, 'energy-capped'], [1, 'bleed-uptime'], [1, 'shank-late'], [1, 'casts-vs-possible'], [1, 'low-rank'],
  ],
  'pet-and-avoidable': [
    [1, 'late-first-dm'], [1, 'tank-hit-while-tank-alive'], [1, 'energy-capped'], [1, 'bleed-uptime'],
    [1, 'casts-vs-possible'], [1, 'low-rank'],
  ],
  // Energy capped for exactly 5.0 % of alive time, which is not over the threshold.
  resources: [[1, 'late-first-dm'], [1, 'bleed-uptime'], [1, 'wasted-cp'], [1, 'casts-vs-possible'], [1, 'low-rank']],
  'tank-hits': [
    [1, 'late-first-dm'], [1, 'tank-hit-while-tank-alive'], [1, 'energy-capped'], [1, 'bleed-uptime'],
    [1, 'casts-vs-possible'],
    [2, 'late-first-dm'], [2, 'tank-hit-while-tank-alive'], [2, 'bleed-uptime'], [2, 'casts-vs-possible'],
  ],
}

describe('findings on the synthetic logs', () => {
  it.each(Object.keys(expected))('%s', (name) => {
    expect(pairs(oracle(name))).toEqual(expected[name])
  })

  it('every kind in the rules fires on some log', () => {
    const fired = new Set(Object.values(expected).flat().map(([, k]) => k))
    expect([...fired].sort()).toEqual(Object.keys(rules.spec.findings).sort())
  })

  it('counts and values', () => {
    expect(one(oracle('dm-ready-cp'), 'dm-wait')).toEqual({ kind: 'dm-wait', tier: 'FIX', pull: 1, count: 1, value: 3 })
    expect(one(oracle('dm-ready-cp'), 'dm-wait-near')).toMatchObject({ tier: 'WATCH', count: 2 })
    expect(one(oracle('deadly-drops'), 'bleed-uptime')).toMatchObject({ count: 1, value: 85 })
    expect(one(oracle('deadly-drops'), 'late-first-dm')).toMatchObject({ value: 10 })
    expect(one(oracle('pet-and-avoidable'), 'energy-capped')).toMatchObject({ value: 6.7 })
    expect(one(oracle('resources'), 'wasted-cp')).toMatchObject({ count: 1, value: 2 })
    expect(one(oracle('no-death'), 'shank-late')).toMatchObject({ tier: 'WATCH', value: 2.3 })
    expect(one(oracle('early-death'), 'avoidable-death')).toMatchObject({ count: 1 })
    expect(one(oracle('ground-effect'), 'avoidable-hits')).toEqual({ kind: 'avoidable-hits', tier: 'WATCH', pull: 1, count: 1, value: 2 })
    expect(one(oracle('deadly-drops'), 'deadly-drop-in-melee')).toMatchObject({ count: 1 })
    expect(one(oracle('cp-carry'), 'rupture-while-dm-ready')).toMatchObject({ count: 1 })
    expect(one(oracle('tank-hits'), 'tank-hit-while-tank-alive')).toMatchObject({ pull: 1, count: 2 })
    expect(one(oracle('add-swap'), 'add-time')).toEqual({ kind: 'add-time', tier: 'INFO', pull: 1, count: 2, value: 12 })
    expect(one(oracle('basic'), 'casts-vs-possible')).toEqual({ kind: 'casts-vs-possible', tier: 'INFO', pull: 1, count: 1 })
  })
})

describe('boundaries on an edited report', () => {
  // basic's one pull with no waits, no tank hits and no deaths.
  const base = () => oracle('basic')
  const wait = (ready_4cp_s: number, ready_5cp_s: number | null) => ({
    wait_s: 6, cp_when_ready: 2, rupture_while_ready: false, casts_while_ready: [], ready_4cp_s, ready_5cp_s,
  })
  const tankHit = (tank_alive: boolean | null) => ({ at_s: 5, ability: 'Rime Slam', spell_id: 1302623, tank_alive })
  const kinds = (r: Report) => buildFindings(r, rules).map((f) => f.kind)

  it.each([
    ['3 s at 5 CP', wait(3, 3), 'dm-wait', 3],
    ['5 s at 4+ CP, 3 s of it at 5 CP', wait(5, 3), 'dm-wait', 3],
    ['2.9 s at 5 CP', wait(2.9, 2.9), 'dm-wait-near', undefined],
    ['4 s at 4 CP and 2 s at 5 CP', wait(6, 2), 'dm-wait-near', undefined],
    ['2 s at 4 CP', wait(2, 0), 'dm-wait-near', undefined],
    ['6 s at 4+ CP, with the seconds at 5 CP unknown', wait(6, null), 'dm-wait-near', undefined],
    ['1.9 s at 4 CP', wait(1.9, 0), undefined, undefined],
  ])('a Death Mark hold of %s', (_, w, kind, value) => {
    const r = base()
    r.pulls[0].death_mark_waits = [w]
    const raised = buildFindings(r, rules).filter((f) => f.kind.startsWith('dm-wait'))
    expect(raised).toEqual(kind ? [{ kind, tier: kind === 'dm-wait' ? 'FIX' : 'WATCH', pull: 1, count: 1, ...(value && { value }) }] : [])
  })

  it.each([
    [{ Garrote: 90, Rupture: 84.9 }, { tier: 'FIX', count: 1, value: 84.9 }],
    [{ Garrote: 90, Rupture: 85 }, undefined],
    [{ Garrote: 89.9, Rupture: 85 }, { tier: 'FIX', count: 1, value: 89.9 }],
    [{ Garrote: 89.9, Rupture: 84.9 }, { tier: 'FIX', count: 2, value: 84.9 }],
  ])('bleed uptimes of %o', (ups, want) => {
    const r = base()
    Object.assign(r.pulls[0].uptime_pct, ups)
    const got = one(r, 'bleed-uptime')
    if (want) expect(got).toMatchObject(want)
    else expect(got).toBeUndefined()
  })

  it('the bleed evidence and trend name the bleed furthest under its own line, not the lowest one', () => {
    const r = base()
    Object.assign(r.pulls[0].uptime_pct, { Garrote: 88, Rupture: 86 })
    const rule = rules.spec.findings['bleed-uptime']
    expect(findings['bleed-uptime'].evidence(r.pulls, rule, rules)).toBe('worst 88.0% (Garrote, pull 1)')
    expect(findings['bleed-uptime'].trend.of(r.pulls[0], rule, rules)).toBe(88)
  })

  it('tank hits count when a tank is alive or unknown, not when every tank is dead', () => {
    const r = base()
    r.pulls[0].tank_hits = [tankHit(true), tankHit(false), tankHit(null)]
    expect(one(r, 'tank-hit-while-tank-alive')).toMatchObject({ tier: 'FIX', count: 2 })
    r.pulls[0].tank_hits = [tankHit(false)]
    expect(kinds(r)).not.toContain('tank-hit-while-tank-alive')
  })

  it('a death to a tank ability is not an avoidable death', () => {
    const r = base()
    const recap = [{ dt: -1, ability: 'Rime Slam', spell_id: 1302623, amount: 900 }]
    r.pulls[0].deaths = [{ at_s: 10, killing_blow: recap[0], recap }]
    expect(kinds(r)).not.toContain('avoidable-death')
  })

  it('avoidable hits count from over_median above the raid median, and the worst is the value', () => {
    const r = base()
    const hits = (me: number, raid_median: number) => ({ me, raid_median, raid_max: 20 })
    r.pulls[0].avoidable_hits = { Blizzard: hits(12, 11), Snowdrift: hits(3.5, 2) }
    expect(kinds(r)).not.toContain('avoidable-hits')
    r.pulls[0].avoidable_hits = { Blizzard: hits(13, 11), 'Stalagmite Upheaval': hits(5, 1.5), Snowdrift: hits(1, 0) }
    expect(one(r, 'avoidable-hits')).toMatchObject({ tier: 'WATCH', count: 2, value: 3.5 })
  })

  it('a pull with zero alive time has no rate-based findings', () => {
    const r = base()
    r.pulls[0].alive_s = r.pulls[0].boss_s = 0
    expect(kinds(r)).not.toContain('energy-capped')
    expect(kinds(r)).not.toContain('bleed-uptime')
    expect(kinds(r)).not.toContain('casts-vs-possible')
  })

  it('a first Death Mark exactly at the threshold is not late', () => {
    const r = base()
    r.pulls[0].first_death_mark_s = rules.spec.findings['late-first-dm'].max_s
    expect(kinds(r)).not.toContain('late-first-dm')
  })

  it('the tier comes from the rules', () => {
    const edited = structuredClone(rules)
    edited.spec.findings['casts-vs-possible'].tier = 'WATCH'
    expect(buildFindings(base(), edited).find((f) => f.kind === 'casts-vs-possible')?.tier).toBe('WATCH')
  })
})

describe('low-rank', () => {
  const lowRank = (r: Report) => buildFindings(r, rules).filter((f) => f.kind === 'low-rank')

  it('a pull with 5 rank-1 Death Marks raises one FIX with count 5', () => {
    const r = oracle('basic')
    r.pulls[0].cast_ids = { 'Death Mark': { 1316709: 5 } }
    expect(lowRank(r)).toEqual([{ kind: 'low-rank', tier: 'FIX', pull: 1, count: 5 }])
  })

  it('the sim pull raises none', () => {
    expect(lowRank(oracle('sim-deep-sub'))).toEqual([])
  })

  it('a null cast_ids raises none', () => {
    const r = oracle('basic')
    r.pulls[0].cast_ids = null
    expect(lowRank(r)).toEqual([])
  })

  it('top_rank lists every spell the sim casts, at the IDs it casts', () => {
    const [sim] = oracle('sim-deep-sub').pulls
    const cast = Object.entries(sim.cast_ids ?? {}).map(([name, ids]) => [name, Object.keys(ids).map(Number).sort()])
    const top = Object.entries(rules.spec.top_rank).map(([name, ids]) => [name, [...ids].sort()])
    expect(Object.fromEntries(top)).toEqual(Object.fromEntries(cast))
  })
})
