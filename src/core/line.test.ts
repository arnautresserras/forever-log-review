import { describe, expect, it } from 'vitest'
import { splitLine } from './line.ts'

describe('splitLine', () => {
  it('reads the header line', () => {
    const { fields } = splitLine(
      '12/14/2026 21:11:14.0010  COMBAT_LOG_VERSION,22,ADVANCED_LOG_ENABLED,1,BUILD_VERSION,1.60.1,PROJECT_ID,18',
    )
    expect(fields[0]).toBe('COMBAT_LOG_VERSION')
    expect(fields).toHaveLength(8)
  })

  it('strips quotes from names and keeps nil as a string', () => {
    const { fields } = splitLine(
      '12/14/2026 21:15:02.1234  SPELL_CAST_SUCCESS,Player-1-0000AAAA,"Testrogue-Realm-EU",0x511,0x0,0000000000000000,nil,0x80000000,0x80000000,1752,"Sinister Strike",0x1',
    )
    expect(fields[0]).toBe('SPELL_CAST_SUCCESS')
    expect(fields[2]).toBe('Testrogue-Realm-EU')
    expect(fields[6]).toBe('nil')
    expect(fields[10]).toBe('Sinister Strike')
  })

  it('preserves non-ASCII names', () => {
    const { fields } = splitLine(
      '12/14/2026 21:15:03.0000  UNIT_DIED,0000000000000000,nil,0x80000000,0x80000000,Player-1-0000BBBB,"Kéth-Naköa-EU",0x512,0x0',
    )
    expect(fields[6]).toBe('Kéth-Naköa-EU')
  })

  it('gives timestamps in seconds', () => {
    const a = splitLine('12/14/2026 23:59:59.2500  SWING_DAMAGE,x')
    const b = splitLine('12/15/2026 00:00:00.7500  SWING_DAMAGE,x')
    expect(b.t - a.t).toBe(1.5)
  })

  it('computes times as Python does, so differences are the same floats', () => {
    const a = splitLine('12/14/2026 20:00:10.0000  SWING_DAMAGE,x')
    const b = splitLine('12/14/2026 20:00:17.2000  SWING_DAMAGE,x')
    expect(b.t - a.t).toBe(7.200000047683716)
  })

  it('keeps pipe-joined power fields as one field', () => {
    const { fields } = splitLine(
      '12/14/2026 21:15:04.5000  SPELL_CAST_SUCCESS,Player-1-0000AAAA,"Testrogue-Realm-EU",0x511,0x0,0000000000000000,nil,0x80000000,0x80000000,2098,"Eviscerate",0x1,Player-1-0000AAAA,0000000000000000,100,100,0,0,0,0,0,0,3|4,75|0,100|5,25|5,0.0,0.0,0,0.0,60',
    )
    expect(fields[22]).toBe('3|4')
    expect(fields[25]).toBe('25|5')
  })

  it('reads a doubled quote inside a quoted field as one quote', () => {
    expect(splitLine('12/14/2026 21:15:05.0000  X,"a ""b"" c"').fields[1]).toBe('a "b" c')
  })
})
