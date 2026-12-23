import { describe, expect, it } from 'vitest'
import { detectPlayers } from './build.ts'
import { createParser, findPlayer, LogError, type Facts } from './parse.ts'

const ROGUE = 'Player-1-0000AAAA'
const MAGE = 'Player-1-0000BBBB'
const BOSS = 'Creature-0-1-3052-1-1-0000000001'
const ADV = (guid: string, ptype: string, cur: string, cost: string) =>
  `${guid},0000000000000000,100,100,0,0,0,0,0,0,${ptype},${cur},100,${cost},0.0,0.0,0,0.0,60`

const LOG = [
  '12/14/2026 21:00:00.0000  COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18',
  `12/14/2026 21:00:01.0000  SPELL_CAST_SUCCESS,${MAGE},"Testmage-Realm-EU",0x511,0x0,0000000000000000,nil,0x80000000,0x80000000,133,"Fireball",0x4,${ADV(MAGE, '0', '100', '10')}`,
  '12/14/2026 21:00:02.0000  ENCOUNTER_START,3491,"Chillhowl",243,10,3052',
  `12/14/2026 21:00:02.0000  COMBATANT_INFO,${ROGUE},0,1,2`,
  `12/14/2026 21:00:03.0000  SPELL_CAST_SUCCESS,${ROGUE},"Testrogue-Realm-EU",0x511,0x0,${BOSS},"Chillhowl",0x10a48,0x0,1,"Death Mark",0x1,${ADV(ROGUE, '3|4', '75|0', '25|5')}`,
  '12/14/2026 21:00:04.0000  SPELL_CAST_START,whatever',
  '12/14/2026 21:00:10.0000  ENCOUNTER_END,3491,"Chillhowl",243,10,0,8000',
  '12/14/2026 21:00:11.0000  ENCOUNTER_START,3491,"Chillhowl",243,10,3052',
  '12/14/2026 21:00:20.0000  ENCOUNTER_START,3491,"Chillhowl",243,10,3052',
  '12/14/2026 21:00:30.0000  ENCOUNTER_END,3491,"Chillhowl",243,10,1,10000',
  '12/14/2026 21:00:31.0000  ENCOUNTER_END,3491,"Chillhowl",243,10,1,10000',
  '12/14/2026 21:00:32.0000  ENCOUNTER_START,3491,"Chillhowl",243,10,3052',
].join('\r\n') + '\r\n'

function parse(chunks: string[]): Facts {
  const p = createParser()
  for (const c of chunks) p.push(c)
  return p.finish()
}

function thrown(text: string): LogError {
  try {
    parse([text])
  } catch (e) {
    return e as LogError
  }
  throw new Error('no error thrown')
}

describe('createParser', () => {
  it('gives the same facts however the text is chunked', () => {
    const whole = parse([LOG])
    const cr = LOG.indexOf('\r\n')
    expect(parse([LOG.slice(0, cr + 1), LOG.slice(cr + 1)])).toEqual(whole)
    expect(parse([LOG.slice(0, 50), LOG.slice(50, 333), LOG.slice(333)])).toEqual(whole)
    expect(parse([...LOG])).toEqual(whole)
  })

  it('keeps the kinds the metrics read and drops the rest', () => {
    const kinds = parse([LOG]).events.map((e) => e.kind)
    expect(kinds).not.toContain('SPELL_CAST_START')
    expect(kinds).toContain('COMBATANT_INFO')
  })

  it('reads the advanced block of a finisher', () => {
    const dm = parse([LOG]).events.find((e) => e.spell === 'Death Mark')
    expect(dm).toMatchObject({ src: ROGUE, dst: BOSS, spellId: 1, powerTypes: [3, 4], curPower: [75, 0], maxPower: [100], powerCost: [25, 5] })
  })

  it('keeps the time of the first line, which is not an event', () => {
    const { start, events } = parse([LOG])
    expect(events[0].t - start).toBe(1)
  })

  it('slices encounters as the oracle: a new start replaces an open one, a lone end is ignored', () => {
    const { encounters, events } = parse([LOG])
    expect(encounters.map((e) => [e.success, e.end - e.start])).toEqual([[false, 8], [true, 10]])
    for (const e of encounters) {
      expect(events[e.first].kind).toBe('ENCOUNTER_START')
      expect(events[e.last].kind).toBe('ENCOUNTER_END')
    }
    expect(encounters[0].first).toBe(1)
    expect(encounters[1].first).toBe(6)
  })

  it('refuses a header without advanced logging, naming its line', () => {
    const lines = LOG.split('\r\n')
    lines.splice(2, 0, '12/14/2026 21:00:01.5000  COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,0,BUILD_VERSION,1.60.1,PROJECT_ID,18')
    const e = thrown(lines.join('\n'))
    expect(e).toBeInstanceOf(LogError)
    expect(e).toMatchObject({ code: 'advanced-logging-off', line: 3 })
  })

  it('refuses a malformed line, naming it', () => {
    expect(thrown(`${LOG}not a log line\n`)).toMatchObject({ code: 'bad-line', line: 13 })
  })

  it('records players by GUID with their names', () => {
    expect(parse([LOG]).players).toEqual(new Map([[MAGE, 'Testmage-Realm-EU'], [ROGUE, 'Testrogue-Realm-EU']]))
  })
})

describe('picking the player', () => {
  const specs = (minRaidSize: number) =>
    [{ id: 'deep-sub', rules: { spec: { class: 'Rogue', tree: 'Subtlety', detect_spells: ['Death Mark', 'Garrote'], pulls: { min_raid_size: minRaidSize } } } }]

  it('detects the Death Mark caster, not the mage', () => {
    expect(detectPlayers(parse([LOG]), specs(6))).toEqual([{ guid: ROGUE, name: 'Testrogue-Realm-EU', spec: 'deep-sub' }])
  })

  it('skips a caster who is only in pulls smaller than a raid', () => {
    expect(detectPlayers(parse([LOG]), specs(11))).toEqual([])
  })

  it('reads index, size and instance from ENCOUNTER_START', () => {
    expect(parse([LOG]).encounters.map((e) => [e.index, e.size, e.instance])).toEqual([[1, 10, '3052'], [2, 10, '3052']])
  })

  it('names an encounter after the latest zone change with its instance id, and drops zone changes', () => {
    const start = (at: string, instance: string) => `12/14/2026 21:00:${at}.0000  ENCOUNTER_START,3491,"Chillhowl",243,10,${instance}`
    const end = (at: string) => `12/14/2026 21:00:${at}.0000  ENCOUNTER_END,3491,"Chillhowl",243,10,0,1000`
    const zone = (at: string, id: string, name: string) => `12/14/2026 21:00:${at}.0000  ZONE_CHANGE,${id},"${name}",0`
    const facts = parse([[
      LOG.split('\r\n')[0],
      start('01', '3052'), end('02'),
      zone('03', '1', 'Winterspring'),
      start('04', '3052'), end('05'),
      zone('06', '3052', 'The Barrow Deeps'),
      start('07', '3052'), end('08'),
      zone('09', '1', 'Winterspring'),
      start('10', '3052'), end('11'),
    ].join('\n')])
    expect(facts.encounters.map((e) => e.zone)).toEqual([undefined, undefined, 'The Barrow Deeps', 'The Barrow Deeps'])
    expect(facts.events.map((e) => e.kind)).not.toContain('ZONE_CHANGE')
  })

  it('finds a player by name and refuses an unknown one', () => {
    const facts = parse([LOG])
    expect(findPlayer(facts, 'Testrogue-Realm-EU')).toBe(ROGUE)
    expect(() => findPlayer(facts, 'Testnobody-Realm-EU')).toThrow(expect.objectContaining({ code: 'player-not-found' }))
  })
})
