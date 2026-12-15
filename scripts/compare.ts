export interface Comparison {
  ok: boolean
  checked: number
  mismatches: string[]
  notImplemented: string[]
  unexpected: string[]
}

const FLOAT_TOLERANCE = 0.5

class OracleNumber {
  value: number
  float: boolean
  constructor(value: number, float: boolean) {
    this.value = value
    this.float = float
  }
}

// Python's json writes every float with a '.' or an exponent, so the source text tells floats
// from integers without a per-key table (plan D3).
function parseOracle(text: string): unknown {
  return JSON.parse(text, (_key: string, value: unknown, context?: { source?: string }) => {
    if (typeof value !== 'number') return value
    if (context?.source === undefined) throw new Error('JSON.parse reviver has no context.source; Node >= 22 required')
    return new OracleNumber(value, /[.eE]/.test(context.source))
  })
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof OracleNumber)
}

export function compare(oracleText: string, actual: unknown, strict: boolean): Comparison {
  const result: Comparison = { ok: true, checked: 0, mismatches: [], notImplemented: [], unexpected: [] }
  const show = (v: unknown) => (v instanceof OracleNumber ? String(v.value) : JSON.stringify(v))
  const mismatch = (path: string, expected: unknown, got: unknown) =>
    result.mismatches.push(`${path}: oracle ${show(expected)}, ts ${show(got)}`)

  function walk(expected: unknown, got: unknown, path: string): void {
    if (expected instanceof OracleNumber) {
      result.checked++
      const ok = typeof got === 'number' &&
        (expected.float ? Math.abs(got - expected.value) <= FLOAT_TOLERANCE : got === expected.value)
      if (!ok) mismatch(path, expected, got)
    } else if (Array.isArray(expected)) {
      if (!Array.isArray(got)) { result.checked++; mismatch(path, expected, got); return }
      if (got.length !== expected.length) mismatch(`${path}.length`, expected.length, got.length)
      for (let i = 0; i < Math.min(expected.length, got.length); i++) walk(expected[i], got[i], `${path}[${i}]`)
    } else if (isRecord(expected)) {
      if (!isRecord(got)) { result.checked++; mismatch(path, expected, got); return }
      for (const key of Object.keys(expected)) {
        if (key in got) walk(expected[key], got[key], `${path}.${key}`)
        else result.notImplemented.push(`${path}.${key}`)
      }
      for (const key of Object.keys(got)) {
        if (!(key in expected)) result.unexpected.push(`${path}.${key}`)
      }
    } else {
      result.checked++
      if (got !== expected) mismatch(path, expected, got)
    }
  }

  walk(parseOracle(oracleText), actual, '$')
  result.ok = result.mismatches.length === 0 && result.unexpected.length === 0 &&
    (!strict || result.notImplemented.length === 0)
  return result
}
