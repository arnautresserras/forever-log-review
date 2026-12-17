import { describe, expect, it } from 'vitest'
import { convertSim } from './convert-sim.ts'

const kinds = (log: string) => log.trim().split('\n').map((l) => l.split('  ')[1].split(',')[0])

describe('convertSim', () => {
  it('turns a cast, its energy spend and a hit into the matching events', () => {
    const log = convertSim([
      '00:01:000;[Player (#1)] Casting {SpellID: 16511} (Cost = 30.000, Cast Time = 0s, GCD = 1s, Effective Time = 1s)',
      '00:01:000;[Player (#1)] Spent 30.000 energy from {SpellID: 16511} (80.000 --> 50.000) of 100 total.',
      '00:01:000;[Player (#1)] [Target 1] {SpellID: 16511} Hit for 244.086 damage (SpellSchool: 1). (Threat: 173.301)',
    ].join('\n'))
    expect(kinds(log)).toEqual([
      'COMBAT_LOG_VERSION', 'ENCOUNTER_START', 'COMBATANT_INFO', 'SPELL_CAST_SUCCESS', 'SPELL_DAMAGE', 'ENCOUNTER_END',
    ])
  })

  it('names the line of a spell ID missing from the table', () => {
    expect(() => convertSim([
      '00:00:000;[Player (#1)] No available actions!',
      '00:01:000;[Player (#1)] Casting {SpellID: 999999} (Cost = 0.000, Cast Time = 0s, GCD = 0s, Effective Time = 0s)',
    ].join('\n'))).toThrow(/^line 2: unknown SpellID 999999/)
  })

  it('names the line of an unhandled line shape', () => {
    expect(() => convertSim([
      '00:00:000;[Player (#1)] No available actions!',
      '00:00:500;[Player (#1)] No available actions!',
      '00:01:000;[Player (#1)] [Target 1] {SpellID: 16511} Parry (SpellSchool: 1). (Threat: 0.000)',
    ].join('\n'))).toThrow(/^line 3: unhandled line shape/)
  })
})
