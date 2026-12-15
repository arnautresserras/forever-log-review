import { describe, expect, it } from 'vitest'
import { compare } from './compare.ts'

const oracle = '{"player": "P", "pulls": [{"pull": 1, "kill": true, "duration_s": 183.0}]}'
const actual = (pull: Record<string, unknown>) => ({ player: 'P', pulls: [{ pull: 1, kill: true, duration_s: 183, ...pull }] })

describe('compare', () => {
  it('passes identical values and counts every leaf', () => {
    const r = compare(oracle, actual({}), false)
    expect(r).toMatchObject({ ok: true, checked: 4, mismatches: [], notImplemented: [], unexpected: [] })
  })

  it('accepts a float within 0.5', () => {
    expect(compare(oracle, actual({ duration_s: 183.5 }), false).ok).toBe(true)
  })

  it('rejects a float 0.6 off', () => {
    const r = compare(oracle, actual({ duration_s: 183.6 }), false)
    expect(r.ok).toBe(false)
    expect(r.mismatches).toEqual(['$.pulls[0].duration_s: oracle 183, ts 183.6'])
  })

  it('rejects an integer off by 1', () => {
    const r = compare(oracle, actual({ pull: 2 }), false)
    expect(r.ok).toBe(false)
    expect(r.mismatches).toHaveLength(1)
  })

  it('treats a missing key as not implemented: passes non-strict, fails strict', () => {
    const missing = { player: 'P', pulls: [{ pull: 1, kill: true }] }
    const loose = compare(oracle, missing, false)
    expect(loose.ok).toBe(true)
    expect(loose.notImplemented).toEqual(['$.pulls[0].duration_s'])
    expect(compare(oracle, missing, true).ok).toBe(false)
  })

  it('fails on a key the oracle lacks, even non-strict', () => {
    const r = compare(oracle, actual({ extra: 1 }), false)
    expect(r.ok).toBe(false)
    expect(r.unexpected).toEqual(['$.pulls[0].extra'])
  })

  it('fails on a different array length', () => {
    const r = compare(oracle, { player: 'P', pulls: [] }, false)
    expect(r.ok).toBe(false)
    expect(r.mismatches).toEqual(['$.pulls.length: oracle 1, ts 0'])
  })

  it('compares strings and booleans exactly', () => {
    expect(compare(oracle, actual({ kill: false }), false).ok).toBe(false)
    expect(compare(oracle, { ...actual({}), player: 'Q' }, false).ok).toBe(false)
  })
})
