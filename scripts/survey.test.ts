import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createSurvey } from './survey-core.ts'

const adv = Array(19).fill('0').join(',')
const rogue = 'Player-1-0000000A,"Testrogue-Realm-EU",0x512,0x0'
const boss = (name: string, npc: number) => `Creature-0-1-3052-1-${npc}-0000000001,"${name}",0x10a48,0x0`
const totem = 'Creature-0-1-3052-1-50-0000000002,"Test Totem",0x2114,0x0'
const nobody = '0000000000000000,nil,0x80000000,0x80000000'

const council = [
  'ENCOUNTER_START,9001,"Council of Test",243,10,3052',
  `SPELL_CAST_START,${boss('Ann', 11)},${nobody},700,"Big Heal",0x8`,
  `SPELL_INTERRUPT,${rogue},${boss('Ann', 11)},1766,"Kick",0x1,700,"Big Heal",0x8`,
  `SPELL_DAMAGE,${boss('Bob', 12)},${rogue},701,"Fire Pool",0x4,${adv},400,400,-1,4,0,0,0,nil,nil,nil`,
  `SPELL_DAMAGE,${nobody},${rogue},702,"Lava",0x4,${adv},50,50,-1,4,0,0,0,nil,nil,nil`,
  `SPELL_AURA_APPLIED,${boss('Bob', 12)},${rogue},703,"Sticky Web",0x1,DEBUFF`,
  `SPELL_AURA_APPLIED,${boss('Bob', 12)},${boss('Bob', 12)},704,"Barkskin",0x8,BUFF`,
  `SPELL_MISSED,${rogue},${boss('Bob', 12)},16511,"Hemorrhage",0x1,IMMUNE,nil`,
  `SPELL_DAMAGE,${totem},${rogue},705,"Friendly Fire",0x4,${adv},9,9,-1,4,0,0,0,nil,nil,nil`,
  `SPELL_ABSORBED,${boss('Bob', 12)},${rogue},Player-1-0000000B,"Testpriest-Realm-EU",0x512,0x0,17,"Shield",0x2,30,40`,
  `SPELL_CAST_SUCCESS,${boss('Image of Testrogue', 13)},${nobody},706,"Mock",0x1`,
  'ENCOUNTER_END,9001,"Council of Test",243,10,1,30000',
].map((l, i) => `12/14/2026 20:00:${String(i).padStart(2, '0')}.0000  ${l}`)

function run(lines: string[]) {
  const s = createSurvey(6)
  for (const l of lines) s.line(l)
  return { text: s.markdown(), players: s.playerNames() }
}
const rowOf = (text: string, start: string) => text.split('\n').find((l) => l.startsWith(`| ${start}`))

describe('survey', () => {
  const { text } = run(council)

  it('lists every hostile unit with its interrupts and immune hits', () => {
    expect(text).toContain('## Council of Test: encounter 9001, instance 3052, 1 pulls, 1 kills')
    expect(rowOf(text, 'Ann')).toBe('| Ann (Creature 11) | 1 | 0 | 0 | 1 | 0 |')
    expect(rowOf(text, 'Bob')).toBe('| Bob (Creature 12) | 1 | 0 | 0 | 0 | 1 |')
    expect(text).not.toContain('Test Totem')
  })

  it('lists hostile and sourceless spells, not friendly ones', () => {
    expect(rowOf(text, '700')).toBe('| 700 | Big Heal | Ann | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 |  |')
    expect(rowOf(text, '701')).toBe('| 701 | Fire Pool | Bob | 1 | 0 | 0 | 1 | 400 | 400 | 1 | 100 | 0 | 0 | 0 |  |')
    expect(rowOf(text, '702')).toContain('| Lava | (no source) |')
    expect(rowOf(text, '703')).toBe('| 703 | Sticky Web | Bob | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 0 | 0 |  |')
    expect(rowOf(text, '704')).toBe('| 704 | Barkskin | Bob | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 1 | 0 |  |')
    expect(text).not.toContain('Friendly Fire')
  })

  it('never writes a player name', () => {
    expect(text).toContain('Image of <player>')
    expect(text).not.toMatch(/Player-|Testpriest|Testrogue/)
    for (const log of ['merged', 'pet-and-avoidable', 'tank-hits', 'night-a']) {
      const r = run(readFileSync(`test-logs/${log}.txt`, 'utf8').split('\n'))
      expect(r.players.length).toBeGreaterThan(0)
      for (const p of r.players) expect(r.text).not.toContain(p)
    }
  })

  it('leaves out a pull whose end was never logged', () => {
    expect(run([...council.slice(0, -1), ...council.map((l) => l.replace('12/14', '12/15'))]).text).toBe(text)
  })

  it('counts a pull repeated in a second file once and skips dungeon pulls', () => {
    expect(run([...council, ...council]).text).toBe(text)
    const merged = run(readFileSync('test-logs/merged.txt', 'utf8').split('\n')).text
    expect(merged).toContain('4 pulls')
    expect(merged).not.toContain('Testgatekeeper')
  })
})
