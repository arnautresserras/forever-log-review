import { describe, expect, it } from 'vitest'
import type { Pull } from '../src/specs/deep-sub/report.ts'
import { buildReport } from '../src/specs/deep-sub/report.ts'
import { cpSpent } from '../src/specs/deep-sub/casts.ts'
import type { Kill, WclEvent } from '../src/wcl/api.ts'
import { toFacts } from '../src/wcl/facts.ts'
import type { OwnPull as EnhancementPull } from '../src/specs/enhancement/report.ts'
import { buildReport as enhancementReport } from '../src/specs/enhancement/report.ts'
import { buildTimelines as enhancementTimelines } from '../src/specs/enhancement/timeline.ts'
import { loadEnhancementRules, loadRules } from './rules.ts'

const ME = 1
const BOSS = 2
const ADD = 3
const actor = (id: number, name: string, type: string) => ({ id, name, type, subType: '', server: null, petOwner: null })

/** A 60 s kill; event times are seconds from the pull's start. */
function kill(events: [t: number, type: string, fields?: Record<string, unknown>][]): Kill {
  return {
    reportStart: 0,
    fight: { id: 1, encounterID: 9001, name: 'Test Boss', startTime: 100_000, endTime: 160_000, kill: true, friendlyPlayers: [1, 11, 12, 13, 14, 15] },
    actors: [actor(ME, 'Testrogue Realm', 'Player'), actor(BOSS, 'Test Boss', 'NPC'), actor(ADD, 'Test Add', 'NPC'), actor(9, 'Odd', 'Mystery')],
    abilities: [
      { gameID: 1, name: 'Melee' }, { gameID: 11275, name: 'Rupture (Rank 6)' }, { gameID: 16511, name: 'Hemorrhage' },
      { gameID: 11354, name: 'Deadly Poison IV' }, { gameID: 700, name: 'Fire Pool (Outer)' },
    ],
    player: ME,
    raidEvents: [],
    events: [
      { timestamp: 100_000, type: 'combatantinfo', sourceID: ME, talentTree: [{ id: 5, nodeID: 105740, rank: 3 }] },
      ...events.map(([t, type, fields]): WclEvent => ({ timestamp: 100_000 + Math.round(t * 1000), type, sourceID: ME, targetID: BOSS, ...fields })),
    ],
  }
}
const energy = (amount: number, cost?: number) => ({ type: 3, amount, max: 100, ...(cost && { cost }) })
const own = (...classResources: object[]) => ({ resourceActor: 1, classResources })
const of = (k: Kill, until?: number) => toFacts(k, until).facts.events.filter((e) => !/ENCOUNTER|COMBATANT/.test(e.kind))

describe('toFacts', () => {
  it('gives one encounter with the player in its roster', () => {
    const { facts, guid } = toFacts(kill([]))
    expect(facts.encounters).toMatchObject([{ id: '9001', name: 'Test Boss', size: 6, start: 100, end: 160, success: true, first: 0, last: 7 }])
    expect(facts.events[6]).toMatchObject({ kind: 'COMBATANT_INFO', src: guid, talents: [{ node: 105740, rank: 3 }] })
    expect(facts.players.get(guid)).toBe('Testrogue Realm')
    expect(buildReport(facts, guid, loadRules()).pulls).toHaveLength(1)
  })

  it('removes rank endings and keeps the spell ID', () => {
    const [rupture, pool] = of(kill([
      [1, 'applydebuff', { abilityGameID: 11275 }],
      [2, 'damage', { abilityGameID: 700, sourceID: BOSS, targetID: ME, amount: 5 }],
    ]))
    expect(rupture).toMatchObject({ kind: 'SPELL_AURA_APPLIED', spell: 'Rupture', spellId: 11275 })
    expect(pool).toMatchObject({ kind: 'SPELL_DAMAGE', spell: 'Fire Pool (Outer)' })
  })

  it("lists a finisher's energy first and cpSpent reads its combo points", () => {
    const [builder, finisher] = of(kill([
      [1, 'cast', { abilityGameID: 16511, ...own(energy(80, 35)) }],
      [2, 'cast', { abilityGameID: 11275, ...own({ type: 4, amount: 5, max: 5, cost: 5 }, energy(60, 25)) }],
    ]))
    expect(cpSpent(builder)).toBe(0)
    expect(finisher).toMatchObject({ powerTypes: [3, 4], curPower: [60, 5], powerCost: [25, 5] })
    expect(cpSpent(finisher)).toBe(5)
  })

  it('keeps two units of one name apart', () => {
    const [a, b] = of(kill([
      [1, 'applydebuff', { abilityGameID: 16511, targetID: ADD, targetInstance: 1 }],
      [1, 'applydebuff', { abilityGameID: 16511, targetID: ADD, targetInstance: 2 }],
    ]))
    expect(a.dstName).toBe(b.dstName)
    expect(a.dst).not.toBe(b.dst)
    expect(a.dst).toMatch(/^Creature-/)
  })

  it('reads Deadly Poison stacks', () => {
    const { facts, guid } = toFacts(kill([
      [0, 'applydebuff', { abilityGameID: 11354 }],
      [30, 'applydebuffstack', { abilityGameID: 11354, stack: 5 }],
    ]))
    const pull = buildReport(facts, guid, loadRules()).pulls[0] as Pull
    expect(pull.deadly).toMatchObject({ pct_at_5: 50, avg_stacks: 3 })
  })

  it('reads energizes with their waste, ticks, deaths and resurrections', () => {
    expect(of(kill([
      [1, 'resourcechange', { abilityGameID: 16511, targetID: ME, resourceChange: 1, resourceChangeType: 4, waste: 1 }],
      [2, 'damage', { abilityGameID: 11275, amount: 50, tick: true }],
      [3, 'death', { sourceID: -1, targetID: ME, abilityGameID: 0 }],
      [4, 'resurrect', { abilityGameID: 700, targetID: ME }],
    ]))).toMatchObject([
      { kind: 'SPELL_ENERGIZE', amount: 1, over: 1, powerType: 4 },
      { kind: 'SPELL_PERIODIC_DAMAGE', amount: 50 },
      { kind: 'UNIT_DIED', src: '0000000000000000' },
      { kind: 'SPELL_RESURRECT' },
    ])
  })
})

describe('swings', () => {
  const swing = (t: number, e?: number): [number, string, Record<string, unknown>] =>
    [t, 'cast', { abilityGameID: 1, melee: true, ...(e !== undefined && own(energy(e))) }]
  const hit = (t: number, amount: number): [number, string, Record<string, unknown>] => [t, 'damage', { abilityGameID: 1, amount }]

  it("takes the energy and the time from the cast, though the hit comes later", () => {
    const events = of(kill([swing(1, 80), [1.005, 'cast', { abilityGameID: 16511, ...own(energy(80, 35)) }], hit(1.02, 200)]))
    expect(events.map((e) => e.kind)).toEqual(['SWING_DAMAGE', 'SPELL_CAST_SUCCESS'])
    expect(events[0]).toMatchObject({ t: 101, amount: 200, powerTypes: [3], curPower: [80] })
  })

  it('reads a missed swing', () => {
    expect(of(kill([swing(1), hit(1, 0)]))).toMatchObject([{ kind: 'SWING_MISSED', t: 101 }])
  })

  it('gives each of two swings in flight its own hit', () => {
    expect(of(kill([swing(1, 70), swing(1.01), hit(1.01, 0), hit(1.03, 200)]))).toMatchObject([
      { kind: 'SWING_DAMAGE', t: 101, amount: 200, curPower: [70] },
      { kind: 'SWING_MISSED', t: 101.01 },
    ])
  })

  it('gives a swing from before the pull no energy', () => {
    expect(of(kill([hit(0, 200)]))).toMatchObject([{ kind: 'SWING_DAMAGE', powerTypes: [], amount: 200 }])
  })
})

describe('an Enhancement kill', () => {
  const TOTEM = 20
  const MATE = 11
  const rules = loadEnhancementRules()
  const mana = (amount: number, cost?: number) => own({ type: 0, amount, max: 1000, ...(cost && { cost }) })
  const onMe = (abilityGameID: number, more?: object) => ({ abilityGameID, targetID: ME, ...more })
  function shaman(events: Parameters<typeof kill>[0], auras: object[] = [], raidEvents: Kill['raidEvents'] = []): Kill {
    const k = kill(events)
    k.actors.push({ ...actor(TOTEM, 'Magma Totem IV', 'Pet'), petOwner: ME }, actor(MATE, 'Testwarrior Realm', 'Player'))
    k.abilities.push(
      { gameID: 10587, name: 'Magma Totem (Rank 4)' }, { gameID: 10414, name: 'Earth Shock (Rank 7)' }, { gameID: 10610, name: 'Windfury Attack' },
      { gameID: 1238931, name: 'Improved Stormstrike' }, { gameID: 10432, name: 'Lightning Shield (Rank 7)' }, { gameID: 408505, name: 'Maelstrom Weapon' },
    )
    Object.assign(k.events[0], { talentTree: [], auras })
    return { ...k, raidEvents }
  }
  const pullOf = (k: Kill) => {
    const { facts, guid } = toFacts(k)
    return enhancementReport(facts, guid, rules).pulls[0] as EnhancementPull
  }
  const listed = (ability: number, name: string, more?: object) => ({ source: ME, ability, name, stacks: 1, ...more })

  it("reads a totem's summon, and the totem as no pet", () => {
    const k = shaman([
      [5, 'summon', { abilityGameID: 10587, targetID: TOTEM, targetInstance: 1 }],
      [7, 'damage', { abilityGameID: 10587, sourceID: TOTEM, sourceInstance: 1, amount: 50 }],
    ])
    expect(pullOf(k).totems).toEqual([{ at_s: 5, spell: 'Magma Totem' }])
    const [summon, hit] = of(k)
    expect(summon).toMatchObject({ kind: 'SPELL_SUMMON', dst: hit.src })
    expect(hit.src).toMatch(/^Creature-/)
  })

  it('reads mana on a cast and on a swing', () => {
    const k = shaman([
      [1, 'cast', { abilityGameID: 10414, ...mana(900, 100) }],
      [2, 'cast', { abilityGameID: 1, melee: true, ...mana(500) }],
      [2, 'damage', { abilityGameID: 1, amount: 200 }],
    ])
    expect(pullOf(k).mana).toEqual({ min_pct: 50, end_pct: 50 })
    const { facts, guid } = toFacts(k)
    expect(enhancementTimelines(facts, guid, rules)[0]?.mana).toEqual([
      { t: 1, mana: 900, max: 1000, cost: 100 }, { t: 2, mana: 500, max: 1000, cost: 0 },
    ])
  })

  it("counts another raid member's Windfury procs, in time order with the player's own", () => {
    const proc = (t: number, sourceID: number) => ({ timestamp: 100_000 + t * 1000, type: 'damage', sourceID, targetID: BOSS, abilityGameID: 10610, amount: 90 })
    const k = shaman([[30, 'damage', { abilityGameID: 10610, amount: 90 }]], [], [proc(10, MATE), proc(50, MATE)])
    expect(of(k).map((e) => e.t)).toEqual([110, 130, 150])
    expect(pullOf(k).windfury).toEqual({ procs: 3, longest_gap_s: 20 })
  })

  it("keeps the player's buffs from the pull that are never removed, with their stacks", () => {
    const k = shaman([], [
      listed(10432, 'Lightning Shield (Rank 7)', { stacks: 3 }), listed(16280, 'Flurry (Rank 5)', { source: MATE }),
    ])
    expect(pullOf(k).self_uptime_pct).toMatchObject({ 'Lightning Shield': 100, Flurry: 0 })
    expect(of(k)).toMatchObject([
      { kind: 'SPELL_AURA_APPLIED', t: 100, spell: 'Lightning Shield' }, { kind: 'SPELL_AURA_APPLIED_DOSE', t: 100, stacks: 3 },
    ])
  })

  it('counts a buff the pull does not list as up when its first event needs it to be', () => {
    expect(pullOf(shaman([[30, 'removebuffstack', onMe(10432, { stack: 2 })]])).self_uptime_pct['Lightning Shield']).toBe(100)
    expect(pullOf(shaman([[30, 'applybuff', onMe(10432)]])).self_uptime_pct['Lightning Shield']).toBe(50)
  })

  it('leaves out a passive talent with the name of the buff it gives', () => {
    const k = shaman([[30, 'applybuff', onMe(1238931)], [45, 'removebuff', onMe(1238931)]], [listed(1223031, 'Improved Stormstrike')])
    expect(pullOf(k).self_uptime_pct['Improved Stormstrike']).toBe(25)
  })
})

describe('until', () => {
  it('drops later events and ends the pull there, not as a kill', () => {
    const k = kill([
      [10, 'applydebuff', { abilityGameID: 16511 }],
      [30, 'removedebuff', { abilityGameID: 16511 }],
      [30.001, 'applydebuff', { abilityGameID: 16511 }],
    ])
    const { facts } = toFacts(k, 30)
    expect(of(k, 30)).toHaveLength(2)
    expect(facts.encounters[0]).toMatchObject({ end: 130, success: false })
    expect(facts.events.at(-1)).toMatchObject({ kind: 'ENCOUNTER_END', t: 130 })
  })
})

describe('what it does not know throws', () => {
  it.each<[string, string, Record<string, unknown>]>([
    ['an event type', 'mystery', { abilityGameID: 16511 }],
    ['an ability', 'applydebuff', { abilityGameID: 12345 }],
    ['a source', 'applydebuff', { abilityGameID: 16511, sourceID: 99 }],
    ['a kind of unit', 'applydebuff', { abilityGameID: 16511, targetID: 9 }],
    ['an own cast without resources', 'cast', { abilityGameID: 16511 }],
    ["a cast with the target's resources", 'cast', { abilityGameID: 16511, resourceActor: 2, classResources: [energy(50)] }],
    ['combo points that were not spent', 'cast', { abilityGameID: 16511, ...own(energy(50), { type: 4, amount: 3, max: 5 }) }],
    ['damage without an amount', 'damage', { abilityGameID: 16511 }],
    ['a stack without its count', 'applydebuffstack', { abilityGameID: 11354 }],
  ])('%s', (_, type, fields) => {
    expect(() => toFacts(kill([[1, type, fields]]))).toThrow(/Warcraft Logs event/)
  })

  it('but skips types no metric reads', () => {
    expect(of(kill([[1, 'heal', { abilityGameID: 12345 }]]))).toEqual([])
  })
})
