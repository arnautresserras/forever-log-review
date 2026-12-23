import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { convertSim, DEEP_SUB, ENHANCEMENT } from './convert-sim.ts'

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
