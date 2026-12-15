// Python's number semantics where the oracle's integer keys depend on them.

export const round1 = (x: number): number => Math.round(x * 10) / 10
export const round2 = (x: number): number => Math.round(x * 100) / 100

// round(x) with no digits: half to even.
export function roundHalfEven(x: number): number {
  const f = Math.floor(x)
  const d = x - f
  if (d !== 0.5) return Math.round(x)
  return f % 2 === 0 ? f : f + 1
}

// a // b for positive floats, as CPython's float_floor_div computes it.
export function floorDiv(a: number, b: number): number {
  const mod = a % b
  const div = (a - mod) / b
  let floor = Math.floor(div)
  if (div - floor > 0.5) floor += 1
  return floor
}
