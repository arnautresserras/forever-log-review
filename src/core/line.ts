export interface Line {
  t: number
  fields: string[]
}

const TIME = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}):(\d{2})\.(\d+)$/

// UTC, not local time: only differences between lines are used, and UTC has no DST jumps.
function parseTime(s: string): number {
  const m = TIME.exec(s)
  if (!m) throw new Error(`bad timestamp: ${s}`)
  const [, mo, d, y, h, mi, sec, frac] = m
  return Date.UTC(+y, +mo - 1, +d, +h, +mi, +sec) + Number(`0.${frac}`) * 1000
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
