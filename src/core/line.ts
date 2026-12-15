export interface Line {
  t: number
  fields: string[]
}

const TIME = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})\.(\d+)$/

// Seconds, computed as Python's datetime.timestamp() does (whole seconds + microseconds / 1e6),
// so differences between lines are the oracle's floats bit for bit and thresholds such as
// `wait < 1.5` decide the same way. UTC, not local time: only differences are used, and UTC
// has no DST jumps; the whole-second offset does not change the float grid.
function parseTime(s: string): number {
  const m = TIME.exec(s)
  if (!m) throw new Error(`bad timestamp: ${s}`)
  const [, mo, d, y, h, mi, sec, frac] = m
  return Date.UTC(+y, +mo - 1, +d, +h, +mi, +sec) / 1000 + Number(frac.slice(0, 6).padEnd(6, '0')) / 1e6
}

// Same rules as Python's csv.reader defaults, which the oracle uses: a quote opens a quoted
// field only at its start, and "" inside one is a literal quote.
function parseCsv(s: string): string[] {
  const fields: string[] = []
  let field = ''
  let quoted = false
  let atStart = true
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c !== '"') field += c
      else if (s[i + 1] === '"') { field += '"'; i++ }
      else quoted = false
    } else if (c === ',') {
      fields.push(field)
      field = ''
      atStart = true
      continue
    } else if (c === '"' && atStart) {
      quoted = true
    } else {
      field += c
    }
    atStart = false
  }
  fields.push(field)
  return fields
}

export function splitLine(line: string): Line {
  const gap = line.indexOf('  ')
  if (gap < 0) throw new Error(`no event separator: ${line}`)
  return { t: parseTime(line.slice(0, gap)), fields: parseCsv(line.slice(gap + 2)) }
}
