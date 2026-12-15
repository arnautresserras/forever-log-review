import { describe, expect, it } from 'vitest'
import { floorDiv, pyRound } from './num.ts'

describe('Python number semantics', () => {
  it('rounds half to even on the exact binary value, as round(x, n)', () => {
    expect(pyRound(12.25, 1)).toBe(12.2)
    expect(pyRound(0.35, 1)).toBe(0.3)
    expect(pyRound(0.45, 1)).toBe(0.5)
    expect(pyRound(1234.565, 2)).toBe(1234.57)
    expect(pyRound(7.200000047683716, 1)).toBe(7.2)
    expect(pyRound(-2.25, 1)).toBe(-2.2)
  })

  it('rounds to an integer half to even, as round(x)', () => {
    expect([0.5, 1.5, 2.5, 3.5, 2.4999].map((x) => pyRound(x, 0))).toEqual([0, 2, 2, 4, 2])
  })

  it('floor-divides as a // b', () => {
    expect(floorDiv(40, 10)).toBe(4)
    expect(floorDiv(39.99, 10)).toBe(3)
    expect(floorDiv(29.5, 20)).toBe(1)
  })
})
