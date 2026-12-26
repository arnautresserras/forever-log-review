import { describe, expect, it } from 'vitest'
import type { Pull } from '../src/specs/deep-sub/report.ts'
import { buildReport } from '../src/specs/deep-sub/report.ts'
import { cpSpent } from '../src/specs/deep-sub/casts.ts'
import type { Kill, WclEvent } from '../src/wcl/api.ts'
import { toFacts } from '../src/wcl/facts.ts'
import type { OwnPull as BeastMasteryPull } from '../src/specs/beast-mastery/report.ts'
import { buildReport as beastMasteryReport } from '../src/specs/beast-mastery/report.ts'
import type { OwnPull as EnhancementPull } from '../src/specs/enhancement/report.ts'
import { buildReport as enhancementReport } from '../src/specs/enhancement/report.ts'
import { buildTimelines as enhancementTimelines } from '../src/specs/enhancement/timeline.ts'
import { loadBeastMasteryRules, loadEnhancementRules, loadRules } from './rules.ts'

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
const ROGUE = loadRules().spec.compare.wcl
const of = (k: Kill, until?: number, wcl = ROGUE) => toFacts(k, wcl, until).facts.events.filter((e) => !/ENCOUNTER|COMBATANT/.test(e.kind))

describe('toFacts', () => {
  it('gives one encounter with the player in its roster', () => {
    const { facts, guid } = toFacts(kill([]), ROGUE)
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
    ]), ROGUE)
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
    const { facts, guid } = toFacts(k, rules.spec.compare.wcl)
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
    const { facts, guid } = toFacts(k, rules.spec.compare.wcl)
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

describe('a Beast Mastery kill', () => {
  const PET = 30
  const HAWK = 31
  const MATE = 11
  const MARK = 14325
  const rules = loadBeastMasteryRules()
  const { wcl } = rules.spec.compare
  function hunter(events: Parameters<typeof kill>[0], raidEvents: Kill['raidEvents'] = []): Kill {
    const k = kill(events)
    k.actors.push(
      { ...actor(PET, 'Testpet', 'Pet'), petOwner: ME }, { ...actor(HAWK, 'Hawk', 'Pet'), petOwner: ME }, actor(MATE, 'Testmate Realm', 'Player'),
    )
    k.abilities.push(
      { gameID: 1293248, name: 'Summon Hawk' }, { gameID: 883, name: 'Call Pet' }, { gameID: 982, name: 'Revive Pet' },
      { gameID: 3009, name: 'Claw (Rank 8)' }, { gameID: MARK, name: "Hunter's Mark (Rank 4)" }, { gameID: 13555, name: 'Serpent Sting (Rank 8)' },
    )
    Object.assign(k.events[0], { talentTree: [] })
    return { ...k, raidEvents }
  }
  const pullOf = (k: Kill, until?: number) => {
    const { facts, guid } = toFacts(k, wcl, until)
    return beastMasteryReport(facts, guid, rules).pulls[0] as BeastMasteryPull
  }
  const swing = (t: number, sourceID: number, amount = 100, more?: object): [number, string, Record<string, unknown>] =>
    [t, 'damage', { abilityGameID: 1, sourceID, amount, ...more }]
  const swings = (from: number, to: number) => Array.from({ length: (to - from) / 2 + 1 }, (_, i) => swing(from + i * 2, PET))

  it('reads a hawk as no pet', () => {
    const k = hunter([
      swing(1, PET, 300),
      [5, 'summon', { abilityGameID: 1293248, targetID: HAWK, targetInstance: 1 }],
      swing(6, HAWK, 100, { sourceInstance: 1 }),
    ])
    const [pet, summon, hawk] = of(k, undefined, wcl)
    expect(pet.src).toMatch(/^Pet-/)
    expect(summon).toMatchObject({ kind: 'SPELL_SUMMON', dst: hawk.src })
    expect(hawk.src).toMatch(/^Creature-/)
    expect(pullOf(k).pet).toMatchObject({ damage_pct: 75, hawk_damage_pct: 25 })
  })

  it('reads a hawk that acts before its first summon in the fight as no pet', () => {
    const k = hunter([swing(1, HAWK), [5, 'summon', { abilityGameID: 1293248, targetID: HAWK }]])
    expect(of(k, undefined, wcl)[0].src).toMatch(/^Creature-/)
    // Also when the pull is cut before that summon.
    expect(of(k, 3, wcl)[0].src).toMatch(/^Creature-/)
  })

  it('counts a pet out since before the pull from its start', () => {
    expect(pullOf(hunter(swings(10, 60))).pet).toMatchObject({ damage_pct: 100, deaths: [], idle_gaps: [{ from_s: 0, gap_s: 10 }] })
  })

  it('reads a pet that dies and is called back', () => {
    const { pet } = pullOf(hunter([
      ...swings(0, 20),
      [21, 'death', { sourceID: -1, targetID: PET, abilityGameID: 0 }],
      [40, 'summon', { abilityGameID: 982, targetID: PET }],
      ...swings(40, 60),
    ]))
    expect(pet.deaths).toMatchObject([{ at_s: 21, back_s: 40 }])
    expect(pet.idle_gaps).toEqual([])
  })

  it("gives a pet's swings and casts their owner", () => {
    const k = hunter([swing(1, PET), [2, 'cast', { abilityGameID: 3009, sourceID: PET }]])
    const { guid } = toFacts(k, wcl)
    expect(of(k, undefined, wcl)).toMatchObject([{ kind: 'SWING_DAMAGE', owner: guid }, { kind: 'SPELL_CAST_SUCCESS', owner: guid }])
  })

  describe("a Hunter's Mark", () => {
    const mark = (t: number, type: string, sourceID = MATE) =>
      ({ timestamp: 100_000 + t * 1000, type, sourceID, targetID: BOSS, abilityGameID: MARK })
    const pct = (...events: Kill['raidEvents']) => pullOf(hunter([swing(0, ME)], events)).support.hunters_mark_pct

    it('from before the pull counts from its start when its first event needs it up', () => {
      expect(pct(mark(30, 'removedebuff'))).toBe(50)
      expect(pct(mark(15, 'refreshdebuff'), mark(45, 'removedebuff'))).toBe(75)
      expect(pct({ ...mark(15, 'applydebuffstack'), stack: 2 })).toBe(100)
    })

    it('put up in the fight counts from then', () => {
      expect(pct(mark(30, 'applydebuff'))).toBe(50)
      expect(pct(mark(15, 'applydebuff'), mark(30, 'removedebuff'))).toBe(25)
    })

    it("by one hunter does not start another's", () => {
      expect(pct(mark(30, 'applydebuff'), mark(45, 'removedebuff', ME))).toBe(100)
      expect(pct(mark(30, 'applydebuff'), mark(45, 'applydebuff', ME))).toBe(50)
    })

    it('from before the pull counts though the pull is cut before its first event', () => {
      expect(pullOf(hunter([swing(0, ME)], [mark(50, 'removedebuff')]), 30).support.hunters_mark_pct).toBe(100)
    })
  })

  it("leaves the player's other debuffs from before the pull out, as the log's boss auras do", () => {
    const k = hunter([swing(0, ME), [30, 'removedebuff', { abilityGameID: 13555 }]])
    expect(of(k, undefined, wcl).map((e) => e.kind)).toEqual(['SWING_DAMAGE', 'SPELL_AURA_REMOVED'])
  })
})

describe('until', () => {
  it('drops later events and ends the pull there, not as a kill', () => {
    const k = kill([
      [10, 'applydebuff', { abilityGameID: 16511 }],
      [30, 'removedebuff', { abilityGameID: 16511 }],
      [30.001, 'applydebuff', { abilityGameID: 16511 }],
    ])
    const { facts } = toFacts(k, ROGUE, 30)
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
    expect(() => toFacts(kill([[1, type, fields]]), ROGUE)).toThrow(/Warcraft Logs event/)
  })

  it('but skips types no metric reads', () => {
    expect(of(kill([[1, 'heal', { abilityGameID: 12345 }]]))).toEqual([])
  })
})
