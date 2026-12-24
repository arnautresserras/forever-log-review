import { describe, expect, it } from 'vitest'
import { createParser } from './parse.ts'
import { buildShared } from './shared.ts'

// The cases of oracle/test_shared.py.
const ME = 'Player-1-01'
const TANK = 'Player-1-02'
const BOSS = 'Creature-0-1-0-1-1-01'
const RULES = {
  spec: { pulls: { min_raid_size: 6 }, cooldowns_s: {}, uptime_auras: [], death_recap_s: 6 },
  encounters: { 1: { name: 'Test Boss', abilities: { 7: { name: 'Slam', tag: 'tank' } } } },
}

const base = (event: string, src: string, dst: string) => `${event},${src},"${src}",0x0,0x0,${dst},"${dst === BOSS ? 'Test Boss' : dst}",0x0,0x0`
const advanced = (unit: string) => `${unit},0,1,1,0,0,0,0,0,0,0,100,100,0,0,0,0,0,60`
const cast = `${base('SPELL_CAST_SUCCESS', ME, BOSS)},75,"Auto Shot",0x1,${advanced(ME)}`
const damage = (event: string, src: string, dst: string, id: number, spell: string, amount: number) =>
  `${base(event, src, dst)},${id},"${spell}",0x1,${advanced(dst)},${amount}`
const slam = (dst: string) => damage('SPELL_DAMAGE', BOSS, dst, 7, 'Slam', 50)
const died = (unit: string) => `${base('UNIT_DIED', unit, unit)},0`
const feigned = (unit: string) => `${base('UNIT_DIED', unit, unit)},1`

// The shared keys of one 60 s pull; `events` are [seconds from pull start, line].
function pull(...events: [at: number, line: string][]) {
  const lines: [number, string][] = [
    [0, 'ENCOUNTER_START,1,"Test Boss",1,10,1'], [0, `COMBATANT_INFO,${ME}`], [0, `COMBATANT_INFO,${TANK}`],
    [1, cast], ...events, [60, 'ENCOUNTER_END,1,"Test Boss",1,10,1,1'],
  ]
  const parser = createParser()
  parser.push(lines.map(([s, l]) => `01/01/2026 20:0${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}.0000  ${l}\n`).join(''))
  const facts = parser.finish()
  return buildShared(facts, facts.encounters[0], 1, ME, RULES).pull
}

describe('Feign Death', () => {
  it('ends a life without a death, and the next cast opens a new one', () => {
    expect(pull([10, feigned(ME)], [15, cast])).toMatchObject({
      deaths: [], died_at_s: null, alive_segments: [[0, 10], [15, 60]], alive_s: 55,
    })
  })

  it('leaves the life closed until the end without a cast', () => {
    expect(pull([10, feigned(ME)])).toMatchObject({ deaths: [], died_at_s: null, alive_segments: [[0, 10]] })
  })

  it('still reports a real death while feigned', () => {
    const p = pull([10, feigned(ME)], [14, slam(ME)], [15, died(ME)])
    expect(p).toMatchObject({ died_at_s: 15, alive_segments: [[0, 10]] })
    expect(p.deaths.map((d) => [d.at_s, d.killing_blow])).toEqual([[15, { ability: 'Slam', spell_id: 7, amount: 50 }]])
  })

  it('reads a death line without the last field as a death', () => {
    expect(pull([10, base('UNIT_DIED', ME, ME)]).died_at_s).toBe(10)
  })

  it('does not count a feigning tank as dead', () => {
    const alive = (down: (unit: string) => string) => pull([5, slam(TANK)], [10, down(TANK)], [15, slam(ME)]).tank_hits.map((h) => h.tank_alive)
    expect([alive(feigned), alive(died)]).toEqual([[true], [false]])
  })
})

it('counts Auto Shot in the player\'s boss damage', () => {
  expect(pull([2, damage('RANGE_DAMAGE', ME, BOSS, 75, 'Auto Shot', 450)], [3, damage('SPELL_DAMAGE', ME, BOSS, 1, 'Arcane Shot', 150)]))
    .toMatchObject({ boss_dps_alive: 10, damage_share: { 'Auto Shot': 75, 'Arcane Shot': 25 } })
})
