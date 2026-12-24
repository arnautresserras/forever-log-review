import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BEAST_MASTERY, convertSim, DEEP_SUB, ENHANCEMENT } from './convert-sim.ts'

const kinds = (log: string) => log.trim().split('\n').map((l) => l.split('  ')[1].split(',')[0])

describe('convertSim', () => {
  it('turns a cast, its energy spend and a hit into the matching events', () => {
    const log = convertSim([
      '00:01:000;[Player (#1)] Casting {SpellID: 16511} (Cost = 30.000, Cast Time = 0s, GCD = 1s, Effective Time = 1s)',
      '00:01:000;[Player (#1)] Spent 30.000 energy from {SpellID: 16511} (80.000 --> 50.000) of 100 total.',
      '00:01:000;[Player (#1)] [Target 1] {SpellID: 16511} Hit for 244.086 damage (SpellSchool: 1). (Threat: 173.301)',
    ].join('\n'), DEEP_SUB)
    expect(kinds(log)).toEqual([
      'COMBAT_LOG_VERSION', 'ENCOUNTER_START', 'COMBATANT_INFO', 'SPELL_CAST_SUCCESS', 'SPELL_DAMAGE', 'ENCOUNTER_END',
    ])
  })

  it('names the line of a spell ID missing from the table', () => {
    expect(() => convertSim([
      '00:00:000;[Player (#1)] No available actions!',
      '00:01:000;[Player (#1)] Casting {SpellID: 999999} (Cost = 0.000, Cast Time = 0s, GCD = 0s, Effective Time = 0s)',
    ].join('\n'), DEEP_SUB)).toThrow(/^line 2: unknown SpellID 999999/)
  })

  it('names the line of an unhandled line shape', () => {
    expect(() => convertSim([
      '00:00:000;[Player (#1)] No available actions!',
      '00:00:500;[Player (#1)] No available actions!',
      '00:01:000;[Player (#1)] [Target 1] {SpellID: 16511} Parry (SpellSchool: 1). (Threat: 0.000)',
    ].join('\n'), DEEP_SUB)).toThrow(/^line 3: unhandled line shape/)
  })
})

describe('the Enhancement sim log', () => {
  const lines = readFileSync('test-logs/enhancement/sim-enhancement.txt', 'utf8').trim().split(/\r?\n/).map((l) => l.split('  ')[1].split(','))
  const of = (kind: string, id: number) => lines.filter((f) => f[0] === kind && f[9] === String(id))

  it.each([
    ['Stormstrike', 17364, 19], ['Lightning Bolt', 15208, 14], ['Earth Shock', 10414, 11], ['Flame Shock', 10448, 7],
    ['Fire Nova', 408345, 8], ['Magma Totem', 10587, 3],
  ])('has the %s casts of the sim', (_, id, n) => {
    expect(of('SPELL_CAST_SUCCESS', id)).toHaveLength(n)
  })

  it('applies Maelstrom Ready! as often as the sim, as a buff on the player', () => {
    const applied = of('SPELL_AURA_APPLIED', 408501)
    expect(applied).toHaveLength(14)
    for (const f of applied) expect([f[1], f[5], f[12]]).toEqual([ENHANCEMENT.player.guid, ENHANCEMENT.player.guid, 'BUFF'])
  })

  it('summons a totem on every totem cast, Windfury Totem before the pull', () => {
    for (const id of [10442, 10497, 10587, 10614]) expect(of('SPELL_SUMMON', id)).toHaveLength(of('SPELL_CAST_SUCCESS', id).length)
    const windfury = lines.findIndex((f) => f[0] === 'SPELL_SUMMON' && f[9] === '10614')
    expect(windfury).toBeGreaterThan(-1)
    expect(windfury).toBeLessThan(lines.findIndex((f) => f[0] === 'ENCOUNTER_START'))
  })

  it('writes mana before the cost, its maximum and the cost on a cast', () => {
    // The advanced block starts at field 12: power type, current, maximum and cost are its 11th to 14th.
    expect(of('SPELL_CAST_SUCCESS', 17364)[0].slice(22, 26)).toEqual(['0', '3640', '5020', '122'])
  })

  it('names the line of a spell ID missing from the table', () => {
    expect(() => convertSim([
      '00:00:000;[Player (#1)] No available actions!',
      '00:01:000;[Player (#1)] Casting {SpellID: 16511} (Cost = 0.000, Cast Time = 0s, GCD = 0s, Effective Time = 0s)',
    ].join('\n'), ENHANCEMENT)).toThrow(/^line 2: unknown SpellID 16511/)
  })
})

describe('the Beast Mastery sim log', () => {
  const PLAYER = BEAST_MASTERY.player.guid
  const lines = readFileSync('test-logs/beast-mastery/sim-beast-mastery.txt', 'utf8').trim().split(/\r?\n/).map((l) => l.split('  ')[1].split(','))
  const of = (kind: string, id: number) => lines.filter((f) => f[0] === kind && f[9] === String(id))

  it.each([
    ['Auto Shot', 75, 71], ['Aimed Shot', 20904, 8], ['Aimed Shot rank 1', 19434, 14], ['Serpent Sting', 13555, 9],
    ['Serpent Sting rank 8', 13551, 3], ['Summon Hawk', 1293527, 14], ['Arcane Shot', 14287, 6], ['Bestial Wrath', 19574, 2],
    ['Rapid Fire', 3045, 1], ['Claw', 3009, 90], ['Bite', 17261, 7], ['Restore Mana (potion)', 17531, 2], ['Dark Rune', 27869, 2],
  ])('has the %s casts of the sim', (_, id, n) => {
    expect(of('SPELL_CAST_SUCCESS', id)).toHaveLength(n)
  })

  it('writes Auto Shot hits as RANGE_DAMAGE and the other shots as SPELL_DAMAGE', () => {
    expect(of('RANGE_DAMAGE', 75)).toHaveLength(71)
    expect(of('SPELL_DAMAGE', 75)).toHaveLength(0)
    for (const id of [20904, 14287, 1293527]) expect(of('SPELL_DAMAGE', id)).toHaveLength(of('SPELL_CAST_SUCCESS', id).length)
  })

  it('names the player as owner on every Cat and Hawk swing and cast', () => {
    const swings = lines.filter((f) => f[0] === 'SWING_DAMAGE')
    const pet = swings.filter((f) => f[1].startsWith('Pet-'))
    const hawks = swings.filter((f) => f[1].startsWith('Creature-') && f[2] === '"Hawk"')
    expect([pet.length, hawks.length]).toEqual([133, 129])
    expect(pet.length + hawks.length).toBe(swings.length)
    // A swing's advanced block starts at field 9 and a cast's at 12: unit, then owner.
    for (const f of swings) expect([f[9], f[10]]).toEqual([f[1], PLAYER])
    for (const f of lines.filter((f) => f[0] === 'SPELL_CAST_SUCCESS' && f[1] !== PLAYER)) expect([f[12], f[13]]).toEqual([f[1], PLAYER])
  })

  it('summons a hawk per Summon Hawk cast, and only summoned hawks swing', () => {
    const summons = lines.filter((f) => f[0] === 'SPELL_SUMMON')
    expect(summons).toHaveLength(14)
    const guids = new Set(summons.map((f) => f[5]))
    expect(guids.size).toBe(14)
    for (const f of lines) if (f[0].startsWith('SWING_') && f[2] === '"Hawk"') expect(guids).toContain(f[1])
  })

  it('writes Bestial Wrath as a buff from the player on the pet', () => {
    const applied = of('SPELL_AURA_APPLIED', 19574)
    expect(applied).toHaveLength(2)
    for (const f of applied) expect([f[1], f[5].slice(0, 4), f[12]]).toEqual([PLAYER, 'Pet-', 'BUFF'])
  })

  it('writes a timed cast when it ends, with the mana before its cost, and drops one that never ends', () => {
    const log = convertSim([
      '00:03:000;[Player (#1)] Casting {SpellID: 20904} (Cost = 310.000, Cast Time = 1.337792642s, GCD = 1.5s, Effective Time = 1.5s) APL: priority 11',
      '00:04:000;[Player (#1)] Gained 30.000 mana from {OtherID: 2, Tag: 1} (3831.256 --> 3861.256) of 4230 total.',
      '00:04:340;[Player (#1)] Spent 310.000 mana from {SpellID: 20904} (3861.256 --> 3551.256) of 4230 total.',
      '00:05:000;[Player (#1)] Casting {OtherID: 4} (Cost = 0.000, Cast Time = 434.782608ms, GCD = 0s, Effective Time = 434.782608ms)',
      '00:05:100;[Player (#1)] No available actions!',
    ].join('\n'), BEAST_MASTERY)
    const casts = log.split('\n').filter((l) => l.includes('SPELL_CAST_SUCCESS'))
    expect(casts).toHaveLength(1)
    expect(casts[0]).toContain('20:00:04.3378')
    expect(casts[0].split(',').slice(22, 26)).toEqual(['0', '3861', '4230', '310'])
  })

  it.each([
    ['cast', 'Casting {SpellID: 999999} (Cost = 0.000, Cast Time = 0s, GCD = 0s, Effective Time = 0s)'],
    ['aura', 'Aura gained: {SpellID: 999999}'],
    ['hit', '[Target 1] {SpellID: 999999} Hit for 1.000 damage (SpellSchool: 1). (Threat: 1.000)'],
  ])('names the line of an unknown spell ID in a pet %s', (_, text) => {
    expect(() => convertSim(`00:00:000;[Player (#1)] No available actions!\n00:01:000;[Player (#1) - Cat] ${text}`, BEAST_MASTERY))
      .toThrow(/^line 2: unknown SpellID 999999/)
  })

  it('names the line of an unhandled pet line shape', () => {
    expect(() => convertSim('00:01:000;[Player (#1) - Cat] Purrs', BEAST_MASTERY)).toThrow(/^line 1: unhandled line shape/)
  })
})
