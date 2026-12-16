// Python's number semantics where the report must equal the oracle's output exactly.

// round(x, digits) as CPython does it: half to even on the exact binary value, so 0.35 (stored
// as 0.3499…) gives 0.3 and 12.25 (exact) gives 12.2. toFixed(100) is the exact decimal
// expansion for any value the report rounds; toFixed(digits) rounds half up on it.
export function pyRound(x: number, digits: number): number {
  const abs = Math.abs(x)
  const exact = abs.toFixed(100)
  const cut = exact.indexOf('.') + (digits > 0 ? digits + 1 : 0)
  const tie = /^\.?50*$/.test(exact.slice(cut))
  // On a tie toFixed rounds up; Python keeps the even neighbour, which may be the one below.
  const r = Number(tie && Number(exact[cut - 1]) % 2 === 0 ? exact.slice(0, cut) : abs.toFixed(digits))
  return x < 0 ? -r : r
}

export const round1 = (x: number): number => pyRound(x, 1)
export const round2 = (x: number): number => pyRound(x, 2)
export const round4 = (x: number): number => pyRound(x, 4)

// a // b for positive floats, as CPython's float_floor_div computes it.
export function floorDiv(a: number, b: number): number {
  const mod = a % b
  const div = (a - mod) / b
  let floor = Math.floor(div)
  if (div - floor > 0.5) floor += 1
  return floor
}
