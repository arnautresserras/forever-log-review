import { describe, expect, it } from 'vitest'
import type { Kill, WclEvent } from '../src/wcl/api.ts'
import { compare, notes, type CastTimeline, type ComparableSpec, type Comparison, type Row, type RowKind, type Side } from '../src/wcl/compare.ts'
import { toFacts } from '../src/wcl/facts.ts'
import { loadRules, loadSpec } from './rules.ts'

const ME = 1
const BOSS = 2
const SPELLS: Record<string, number> = {
  Hemorrhage: 16511, 'Death Mark': 1325758, Eviscerate: 11300, 'Restore Energy': 9512, "Blackhand's Breadth": 1318944,
  'Deadly Poison IV': 11354, 'Crippling Poison': 3408, 'Blood Fury': 20572, 'Eureka!': 1259812, 'Frenzy Potion': 1251936,
  'Major Frenzy Potion': 1251940, Premeditation: 14183,
}
const SUBTLETY = 105740
const ASSASSINATION = 105709

const rules = loadRules()
const spec: ComparableSpec = { ...loadSpec(rules), rules }

type Timed = [t: number, spell: string]
interface Shape { seconds?: number; casts?: Timed[]; debuffs?: Timed[]; damage?: number; node?: number; gear?: unknown[]; killed?: boolean; extra?: WclEvent[] }

/** One player's kill, two minutes long unless told otherwise. */
function kill({ seconds = 120, casts = [], debuffs = [], damage = 1000, node = SUBTLETY, gear, killed = true, extra = [] }: Shape): Kill {
  const at = (t: number) => 100_000 + t * 1000
  const on = { sourceID: ME, targetID: BOSS }
  const events: WclEvent[] = [
    { timestamp: at(0), type: 'damage', ...on, abilityGameID: SPELLS.Hemorrhage, amount: damage },
    ...casts.map(([t, s]) => ({
      timestamp: at(t), type: 'cast', ...on, abilityGameID: SPELLS[s], resourceActor: 1, classResources: [{ type: 3, amount: 50, max: 100 }],
    })),
    ...debuffs.map(([t, s]) => ({ timestamp: at(t), type: 'applydebuff', ...on, abilityGameID: SPELLS[s] })),
    ...extra,
  ]
  return {
    reportStart: 0,
    fight: { id: 1, encounterID: 9001, name: 'Test Boss', startTime: at(0), endTime: at(seconds), kill: killed, friendlyPlayers: [1, 11, 12, 13, 14, 15] },
    actors: [[ME, 'Test Rogue', 'Player'], [BOSS, 'Test Boss', 'NPC']].map(([id, name, type]) =>
      ({ id: id as number, name: name as string, type: type as string, subType: '', server: null, petOwner: null })),
    abilities: Object.entries(SPELLS).map(([name, gameID]) => ({ gameID, name })),
    player: ME,
    raidEvents: [],
    events: [
      { timestamp: at(0), type: 'combatantinfo', sourceID: ME, talentTree: [{ id: 5, nodeID: node, rank: 3 }], gear },
      ...events.sort((a, b) => a.timestamp - b.timestamp),
    ],
  }
}

function side(k: Kill): Side {
  const { facts, guid } = toFacts(k, rules.spec.compare.wcl)
  return {
    pull: spec.buildReport(facts, guid, rules).pulls[0],
    timeline: spec.buildTimelines(facts, guid, rules)[0] as CastTimeline,
  }
}
const run = (ours: Shape, ...theirs: Shape[]) => compare(side(kill(ours)), theirs.map(kill), spec)
const find = (c: ReturnType<typeof compare>, kind: RowKind, key = '') => c.rows.find((r) => r.kind === kind && r.key === key)
const hemos = (n: number): Timed[] => Array.from({ length: n }, (_, i) => [i + 1, 'Hemorrhage'])

describe('median and range', () => {
  const dps = (damages: number[]) => find(run({ damage: 600 }, ...damages.map((damage) => ({ damage }))), 'boss_dps')

  it('of 5 kills, 2 and 1', () => {
    expect(dps([1200, 6000, 2400, 3600, 12000])).toEqual({ kind: 'boss_dps', key: '', pull: 5, median: 30, min: 10, max: 100, kills: 5, better: 'up' })
    expect(dps([1200, 2400])).toMatchObject({ median: 15, min: 10, max: 20, kills: 2 })
    expect(dps([1200])).toMatchObject({ median: 10, min: 10, max: 10, kills: 1 })
  })

  it('is null without kills', () => {
    expect(dps([])).toMatchObject({ pull: 5, median: null, min: null, max: null, kills: 0 })
  })
})

describe('rows', () => {
  it('has every score item, with the better direction from the rules', () => {
    const c = run({ casts: [[3, 'Death Mark']] }, { casts: [[9, 'Death Mark']] })
    expect(c.rows.filter((r) => r.kind === 'score').map((r) => r.key))
      .toEqual(Object.values(rules.spec.score.groups).flatMap((g) => Object.keys(g.items)))
    expect(find(c, 'score', 'first_death_mark_s')).toMatchObject({ pull: 3, median: 9, better: 'down' })
    expect(find(c, 'score', 'garrote_uptime')).toMatchObject({ better: 'up' })
  })

  it('has score items on a pull too short for a score', () => {
    expect(find(run({ seconds: 30, casts: [[3, 'Death Mark']] }, {}), 'score', 'first_death_mark_s')).toMatchObject({ pull: 3 })
  })

  it('counts casts per minute, with 0 for the side that did not cast the spell', () => {
    const c = run({ casts: hemos(4) }, { casts: [...hemos(10), [60, 'Eviscerate']] }, { casts: hemos(6) })
    expect(find(c, 'casts', 'Hemorrhage')).toEqual({ kind: 'casts', key: 'Hemorrhage', pull: 2, median: 4, min: 3, max: 5, kills: 2, better: null })
    expect(find(c, 'casts', 'Eviscerate')).toMatchObject({ pull: 0, median: 0.25, max: 0.5, kills: 1 })
    expect(find(run({ casts: hemos(4) }, {}), 'casts', 'Hemorrhage')).toMatchObject({ pull: 2, median: 0, kills: 0 })
  })

  it('leaves casts made on adds out of the rate', () => {
    const ours = side(kill({ casts: hemos(4) }))
    ours.timeline.adds = [[3, 10]]
    expect(find(compare(ours, [], spec), 'casts', 'Hemorrhage')).toMatchObject({ pull: 1 })
  })

  it('lists consumables and cooldown items by use, not per minute', () => {
    const c = run({ casts: [[5, "Blackhand's Breadth"]] }, { casts: [[5, 'Restore Energy'], [70, 'Restore Energy']] }, {})
    expect(find(c, 'consumable', 'Restore Energy')).toMatchObject({ pull: 0, max: 2, kills: 1 })
    expect(find(c, 'item', "Blackhand's Breadth")).toMatchObject({ pull: 1, max: 0, kills: 0 })
    expect(c.rows.filter((r) => r.kind === 'casts')).toEqual([])
  })

  it('counts two racials in one slot, under cooldowns', () => {
    const c = run({ casts: [[5, 'Blood Fury']] }, { casts: [[5, 'Eureka!']] }, { casts: [[5, 'Eureka!'], [100, 'Eureka!']] })
    expect(find(c, 'item', 'Racial')).toEqual({ kind: 'item', key: 'Racial', pull: 1, median: 1.5, min: 1, max: 2, kills: 2, better: null })
    expect(c.rows.filter((r) => ['Blood Fury', 'Eureka!'].includes(r.key))).toEqual([])
  })

  it('counts two kinds of frenzy potion in one slot', () => {
    const c = run({}, { casts: [[5, 'Frenzy Potion'], [90, 'Major Frenzy Potion']] }, { casts: [[5, 'Major Frenzy Potion']] })
    expect(find(c, 'consumable', 'Frenzy Potion')).toMatchObject({ pull: 0, median: 1.5, kills: 2 })
    expect(c.rows.filter((r) => r.key === 'Major Frenzy Potion')).toEqual([])
  })

  it('come in the approved order', () => {
    const c = run({ casts: [[5, 'Restore Energy'], [6, 'Blood Fury'], [7, 'Hemorrhage']] }, {})
    expect([...new Set(c.rows.map((r) => r.kind))]).toEqual(['score', 'casts', 'item', 'consumable', 'boss_dps', 'item_level'])
  })

  it('leaves out a cast that neither the pull nor the median has', () => {
    const c = run({}, { casts: [[60, 'Eviscerate']] }, {}, {})
    expect(find(c, 'casts', 'Eviscerate')).toBeUndefined()
  })

  it('compares item level without shirt, tabard and empty slots, on both sides', () => {
    const gear = Array.from({ length: 19 }, () => ({ id: 0, itemLevel: 0 }))
    gear[0] = { id: 1, itemLevel: 60 }
    gear[15] = { id: 2, itemLevel: 70 }
    gear[3] = { id: 3, itemLevel: 1 }
    gear[18] = { id: 4, itemLevel: 1 }
    expect(find(run({ gear: gear.slice(0, 1) }, { gear }), 'item_level')).toMatchObject({ pull: 60, median: 65, kills: 1 })
    expect(find(run({}, { gear }), 'item_level')).toMatchObject({ pull: null, median: 65 })
  })
})

describe('a value that is not known', () => {
  it('is null, and left out of the median', () => {
    const gear = [{ id: 1, itemLevel: 60 }]
    expect(find(run({}, { gear }, {}), 'item_level')).toMatchObject({ median: 60, min: 60, kills: 1 })
    expect(find(run({}, {}), 'item_level')).toMatchObject({ median: null, min: null, max: null, kills: 0 })
  })

  it('is null for a score item that does not apply', () => {
    const crippling: Shape = { debuffs: [[1, 'Crippling Poison']] }
    const deadly: Shape = { debuffs: [[1, 'Deadly Poison IV']] }
    expect(find(run(crippling, crippling, deadly), 'score', 'deadly_at_5')).toMatchObject({ pull: null, median: 0, kills: 1 })
  })
})

describe('notes', () => {
  const N = 4
  const given = (...rows: Partial<Row>[]) => notes({
    rows: rows.map((r) => ({ kind: 'score', key: '', pull: 0, median: 0, min: 0, max: 0, kills: N, better: null, ...r })),
    used: Array.from({ length: N }, (_, index) => ({ index })), dropped: [],
  } as unknown as Comparison, spec)
  const tier = (r: Partial<Row>) => given(r)[0]?.tier

  it('have steps for every score item', () => {
    expect(Object.keys(rules.spec.compare.steps.score)).toEqual(Object.values(rules.spec.score.groups).flatMap((g) => Object.keys(g.items)))
  })

  it('reach INFO and WATCH at exactly the step', () => {
    const garrote = (pull: number) => tier({ key: 'garrote_uptime', pull, median: 95, better: 'up' })
    expect([90.1, 90, 85.1, 85, 99].map(garrote)).toEqual([undefined, 'INFO', 'INFO', 'WATCH', undefined])
    // 0.8 - 0.7 and 0.8 - 0.6 are not exactly 0.1 and 0.2 in floating point.
    const use = (pull: number) => tier({ key: 'death_mark_use', pull, median: 0.8, better: 'up' })
    expect([0.71, 0.7, 0.61, 0.6].map(use)).toEqual([undefined, 'INFO', 'INFO', 'WATCH'])
  })

  it('turn round where lower is better', () => {
    const first = (pull: number) => tier({ key: 'first_death_mark_s', pull, median: 3, better: 'down' })
    expect([0, 4.9, 5, 8].map(first)).toEqual([undefined, undefined, 'INFO', 'WATCH'])
  })

  it('cover casts per minute with a step', () => {
    const cast = (key: string, pull: number) => tier({ kind: 'casts', key, pull, median: 12 })
    expect(cast('Hemorrhage', 10.5)).toBe('INFO')
    expect(cast('Hemorrhage', 9)).toBe('WATCH')
    expect(cast('Eviscerate', 0)).toBeUndefined()
  })

  it('note Premeditation at half the median and at none, when most kills cast it', () => {
    const cast = (pull: number, kills = 3) => tier({ kind: 'casts', key: 'Premeditation', pull, median: 1, kills })
    expect([0.51, 0.5, 0.1, 0].map((p) => cast(p))).toEqual([undefined, 'INFO', 'INFO', 'WATCH'])
    expect([cast(0.5, 2), cast(0, 2)]).toEqual([undefined, undefined])
  })

  it('note a consumable that more than half of the kills used and the pull did not', () => {
    const used = (key: string, pull: number, kills: number) => tier({ kind: 'consumable', key, pull, median: 1, kills })
    expect(used('Restore Energy', 0, 3)).toBe('INFO')
    expect(used('Restore Energy', 0, 2)).toBeUndefined()
    expect(used('Restore Energy', 1, 4)).toBeUndefined()
    expect(used('First Aid', 0, 4)).toBeUndefined()
  })

  it('are not given for a null on either side', () => {
    expect(tier({ key: 'garrote_uptime', pull: null, median: 95, better: 'up' })).toBeUndefined()
    expect(tier({ key: 'first_death_mark_s', pull: 9, median: null, better: 'down' })).toBeUndefined()
    expect(tier({ kind: 'casts', key: 'Premeditation', pull: null, median: 1 })).toBeUndefined()
  })

  it('are never given for boss DPS or item level', () => {
    expect(given({ kind: 'boss_dps', pull: 1, median: 900, better: 'up' }, { kind: 'item_level', pull: 1, median: 70, better: 'up' })).toEqual([])
  })

  it('come WATCH first, then INFO, each in row order', () => {
    const at = (key: string, pull: number): Partial<Row> => ({ key, pull, median: 95, better: 'up' })
    expect(given(at('garrote_uptime', 90), at('rupture_uptime', 80), at('hemorrhage_uptime', 91), at('death_mark_uptime', 70))
      .map((n) => [n.tier, n.row.key])).toEqual([
      ['WATCH', 'rupture_uptime'], ['WATCH', 'death_mark_uptime'], ['INFO', 'garrote_uptime'], ['INFO', 'hemorrhage_uptime'],
    ])
  })

  it('come out of a comparison', () => {
    const c = run({ casts: hemos(4) }, { casts: [...hemos(10), [60, 'Premeditation'], [70, 'Restore Energy']] })
    expect(notes(c, spec).filter((n) => n.row.kind !== 'score').map((n) => [n.tier, n.row.key]))
      .toEqual([['WATCH', 'Hemorrhage'], ['WATCH', 'Premeditation'], ['INFO', 'Restore Energy']])
  })
})

describe('dropped kills', () => {
  it('counts one in another build and one that fails to convert, and compares the rest', () => {
    const c = run({}, { damage: 1200 }, { node: ASSASSINATION }, { extra: [{ timestamp: 101_000, type: 'mystery', sourceID: ME, targetID: BOSS, abilityGameID: 16511 }] })
    expect(c.dropped).toEqual([{ index: 1, reason: 'another build' }, { index: 2, reason: expect.stringContaining('unknown type') }])
    expect(c.used.map((u) => u.index)).toEqual([0])
    expect(find(c, 'boss_dps')).toMatchObject({ median: 10, kills: 1 })
  })
})

describe('a wipe', () => {
  const long: Shape = { seconds: 240, casts: [...hemos(4), [90, 'Hemorrhage'], [200, 'Eviscerate']], damage: 1200 }

  it("cuts the kills to the pull's length", () => {
    const c = run({ seconds: 60, casts: hemos(2), killed: false, damage: 600 }, long)
    expect(find(c, 'casts', 'Hemorrhage')).toMatchObject({ pull: 2, median: 4 })
    expect(find(c, 'casts', 'Eviscerate')).toBeUndefined()
    expect(find(c, 'boss_dps')).toMatchObject({ pull: 10, median: 20 })
    expect(c.used[0].timeline.alive).toEqual([[0, 60]])
  })

  it('and a kill is compared with whole kills', () => {
    const c = run({ seconds: 60, casts: hemos(2) }, long)
    expect(find(c, 'casts', 'Hemorrhage')).toMatchObject({ median: 1.25 })
    expect(c.used[0].timeline.alive).toEqual([[0, 240]])
  })
})
