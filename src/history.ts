import type { Pull, Report } from './specs/deep-sub/report.ts'

// Plan 006 D3: bump with a migration whenever the top-level keys of `Pull` change.
export const HISTORY_SCHEMA = 1
export const HISTORY_FORMAT = 'forever-log-review/history'

export interface PullRecord {
  key: string
  schema: number
  guid: string
  player: string
  start: number
  savedAt: string
  commit: string
  pull: Pull
}

export interface Night {
  night: string
  player: string
  records: PullRecord[]
}

export interface ExportFile {
  format: typeof HISTORY_FORMAT
  schema: number
  exportedAt: string
  pulls: PullRecord[]
}

export type HistoryErrorCode = 'not-history' | 'newer-schema' | 'bad-record'

export class HistoryError extends Error {
  code: HistoryErrorCode
  constructor(code: HistoryErrorCode, detail?: string) {
    super(detail ? `${code}: ${detail}` : code)
    this.name = 'HistoryError'
    this.code = code
  }
}

export const pullKey = (guid: string, start: number) => `${guid}@${new Date(start * 1000).toISOString()}`

// `starts[i]` is `facts.encounters[i].start`, the start of `report.pulls[i]`.
export function toRecords(report: Report, starts: number[], meta: { savedAt: string; commit: string }): PullRecord[] {
  return report.pulls.map((pull, i) => ({
    key: pullKey(report.guid, starts[i]),
    schema: HISTORY_SCHEMA,
    guid: report.guid,
    player: report.player,
    start: starts[i],
    savedAt: meta.savedAt,
    commit: meta.commit,
    pull,
  }))
}

// Shifted 6 h back so a raid that runs past midnight stays one night.
export const nightOf = (start: number) => new Date((start - 6 * 3600) * 1000).toISOString().slice(0, 10)

export function nightsOf(records: PullRecord[], guid: string): Night[] {
  const byNight = new Map<string, PullRecord[]>()
  for (const r of records) {
    if (r.guid !== guid) continue
    const n = nightOf(r.start)
    byNight.set(n, [...(byNight.get(n) ?? []), r])
  }
  return [...byNight]
    .map(([night, rs]) => {
      const sorted = rs.sort((a, b) => a.start - b.start)
      return { night, player: sorted[sorted.length - 1].player, records: sorted }
    })
    .sort((a, b) => (a.night < b.night ? 1 : -1))
}

export function nightReport(night: Night): Report {
  return {
    player: night.player,
    guid: night.records[0].guid,
    pulls: night.records.map((r, i) => ({ ...r.pull, pull: i + 1 })),
  }
}

export const exportFile = (records: PullRecord[], exportedAt: string): ExportFile => ({
  format: HISTORY_FORMAT,
  schema: HISTORY_SCHEMA,
  exportedAt,
  pulls: records,
})

export function migrate(record: PullRecord): PullRecord {
  if (record.schema > HISTORY_SCHEMA) throw new HistoryError('newer-schema', record.key)
  return record
}

const fields: [keyof PullRecord, string][] = [
  ['key', 'string'],
  ['schema', 'number'],
  ['guid', 'string'],
  ['player', 'string'],
  ['start', 'number'],
  ['savedAt', 'string'],
  ['commit', 'string'],
  ['pull', 'object'],
]

function isRecord(r: unknown): r is PullRecord {
  if (typeof r !== 'object' || r === null) return false
  const o = r as Record<string, unknown>
  return fields.every(([k, t]) => typeof o[k] === t && o[k] !== null)
}

// One bad record refuses the whole file (plan 006 D7).
export function parseImport(text: string): PullRecord[] {
  let file: unknown
  try {
    file = JSON.parse(text)
  } catch {
    throw new HistoryError('not-history', 'not JSON')
  }
  const f = file as Partial<ExportFile> | null
  if (
    typeof f !== 'object' ||
    f === null ||
    f.format !== HISTORY_FORMAT ||
    typeof f.schema !== 'number' ||
    !Array.isArray(f.pulls)
  ) {
    throw new HistoryError('not-history')
  }
  if (f.schema > HISTORY_SCHEMA) throw new HistoryError('newer-schema')
  return f.pulls.map((r: unknown, i) => {
    if (!isRecord(r)) throw new HistoryError('bad-record', `record ${i}`)
    return migrate(r)
  })
}

// Per key: the higher schema wins, then the later savedAt; a tie keeps the stored record (D7).
export function mergeImport(stored: PullRecord[], incoming: PullRecord[]) {
  const have = new Map(stored.map((r) => [r.key, r]))
  const put: PullRecord[] = []
  let added = 0
  let replaced = 0
  let kept = 0
  for (const r of incoming) {
    const old = have.get(r.key)
    if (!old) {
      added++
    } else if (r.schema > old.schema || (r.schema === old.schema && r.savedAt > old.savedAt)) {
      replaced++
    } else {
      kept++
      continue
    }
    have.set(r.key, r)
    put.push(r)
  }
  return { put, added, replaced, kept }
}
