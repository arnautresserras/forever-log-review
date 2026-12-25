import { ownReport, type Build } from './core/build.ts'
import { round1 } from './core/num.ts'
import { aliveTime } from './core/pull.ts'
import type { Report, SharedPull } from './core/shared.ts'
import { deepSub } from './specs/deep-sub/index.ts'
import type { Pull } from './specs/deep-sub/report.ts'
import { readyWindows, type Timeline } from './specs/deep-sub/timeline.ts'
import { specs } from './specs/index.ts'
import { bandOf, meanScore, type Band } from './specs/score.ts'
import type { Spec, Tier } from './specs/spec.ts'

// Plan 006 D3, plan 007 D3, plan 010 D2, plan 011 D12, plan 013 D1: bump with a migration whenever the
// keys of `Pull` or of its Death Mark waits, the `Timeline` shape or the fields of `PullRecord` change.
export const HISTORY_SCHEMA = 9
export const HISTORY_FORMAT = 'forever-log-review/history'

export interface PullRecord {
  key: string
  schema: number
  guid: string
  player: string
  start: number
  savedAt: string
  commit: string
  // The ID of the spec that built the pull, and the build played in it: null when the log has no talents.
  spec: string
  build: Build | null
  // The pull and timeline as its spec built them; a pull in another build has no timeline (plan 013 D3).
  pull: SharedPull
  timeline?: object
  // The log's zone name; absent when the log named none or the record predates schema 4.
  zone?: string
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

// `starts[i]` is the start of `report.pulls[i]`, the encounter selectPulls kept for it (plan 009 D4).
export function toRecords(
  report: Report,
  starts: number[],
  zones: (string | undefined)[],
  meta: { savedAt: string; commit: string },
  timelines: (object | undefined)[],
  spec: string,
): PullRecord[] {
  return report.pulls.map((pull, i) => ({
    key: pullKey(report.guid, starts[i]),
    schema: HISTORY_SCHEMA,
    guid: report.guid,
    player: report.player,
    start: starts[i],
    savedAt: meta.savedAt,
    commit: meta.commit,
    spec,
    build: report.builds[i],
    pull,
    ...(timelines[i] && { timeline: timelines[i] }),
    ...(zones[i] === undefined ? {} : { zone: zones[i] }),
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
    // Left-out pulls are not stored (plan 009 D4, D7).
    left_out: [],
    builds: night.records.map((r) => r.build),
  }
}

// Undefined for a pull in another build, or saved under schema 1, before timelines were stored.
export const nightTimelines = (night: Night): (object | undefined)[] => night.records.map((r) => r.timeline)

export interface ScoreValue { value: string; band: Band | undefined }

export const scoreValue = (score: number | null, spec: Spec): ScoreValue =>
  score === null ? { value: '—', band: undefined } : { value: String(score), band: bandOf(score, spec.rules) }

export interface LastNight {
  night: string
  pulls: number
  // Null: the kind could not be checked on any of the night's pulls.
  fired: Partial<Record<string, number | null>>
  score: number | null
}

interface BossNight extends LastNight {
  encounter: string
  latest: number
  list: SharedPull[]
}

export interface BossHistory {
  encounterId: string
  encounter: string
  nights: string[]
  score: ScoreValue[]
  rows: { kind: string; tier: Tier; label: string; icon: string; cells: { fired: number | null; pulls: number }[] }[]
}

// Per boss, its nights oldest first, from the pulls in the spec's own build only (plan 013 D12), with
// findings and scores recomputed under the current rules.
function bossNights(records: PullRecord[], guid: string, spec: Spec): Map<string, BossNight[]> {
  const out = new Map<string, BossNight[]>()
  for (const night of nightsOf(records, guid).reverse()) {
    const report = ownReport(nightReport(night), spec.rules.spec)
    const byBoss = new Map<string, BossNight>()
    for (const p of report.pulls) {
      const b = byBoss.get(p.encounter_id) ??
        { night: night.night, encounter: p.encounter, pulls: 0, latest: 0, fired: {}, score: null, list: [] }
      b.pulls++
      b.latest = night.records[p.pull - 1].start
      b.list.push(p)
      byBoss.set(p.encounter_id, b)
    }
    for (const f of spec.buildFindings(report, spec.rules)) {
      const b = byBoss.get(night.records[f.pull - 1].pull.encounter_id) as BossNight
      b.fired[f.kind] = (b.fired[f.kind] ?? 0) + 1
    }
    for (const [id, b] of byBoss) {
      b.score = meanScore(b.list, spec)
      // Stored before schema 3: no spell IDs, so ranks are unknown, not clean (plan 008 D8).
      if (b.list.every((p) => p.cast_ids === null)) b.fired['low-rank'] = null
      out.set(id, [...(out.get(id) ?? []), b])
    }
  }
  return out
}

// INFO is left out (plan 006 D5).
export function historyGrid(records: PullRecord[], guid: string, spec: Spec, max = 8): BossHistory[] {
  const { findings } = spec.rules.spec
  const kinds = Object.keys(spec.findings).filter((k) => findings[k].tier !== 'INFO')
  const ordered = [...kinds.filter((k) => findings[k].tier === 'FIX'), ...kinds.filter((k) => findings[k].tier === 'WATCH')]
  return [...bossNights(records, guid, spec)]
    .sort((x, y) => (y[1].at(-1) as BossNight).latest - (x[1].at(-1) as BossNight).latest)
    .map(([encounterId, all]) => {
      const shown = all.slice(-max)
      return {
        encounterId,
        encounter: (all.at(-1) as BossNight).encounter,
        nights: shown.map((b) => b.night),
        score: shown.map((b) => scoreValue(b.score, spec)),
        rows: ordered.map((kind) => ({
          kind,
          tier: findings[kind].tier,
          label: findings[kind].label,
          icon: findings[kind].icon,
          cells: shown.map((b) => ({ fired: b.fired[kind] === null ? null : (b.fired[kind] ?? 0), pulls: b.pulls })),
        })),
      }
    })
}

// Per boss, the newest night earlier than `before` that includes it.
export function lastNight(records: PullRecord[], guid: string, before: string, spec: Spec): Map<string, LastNight> {
  const out = new Map<string, LastNight>()
  for (const [id, all] of bossNights(records, guid, spec)) {
    const prev = all.findLast((b) => b.night < before)
    if (prev) out.set(id, { night: prev.night, pulls: prev.pulls, fired: prev.fired, score: prev.score })
  }
  return out
}

export const exportFile = (records: PullRecord[], exportedAt: string): ExportFile => ({
  format: HISTORY_FORMAT,
  schema: HISTORY_SCHEMA,
  exportedAt,
  pulls: records,
})

export function migrate(record: PullRecord): PullRecord {
  if (record.schema > HISTORY_SCHEMA) throw new HistoryError('newer-schema', record.key)
  if (record.schema >= HISTORY_SCHEMA) return record
  // Below schema 9 a pull had no item level, in any build (plan 015 D11).
  const leveled: PullRecord = { ...record, pull: { ...record.pull, item_level: null } }
  const old: PullRecord = {
    ...leveled,
    ...(record.schema < 5 && toSchema5(leveled)),
    // Every record below schema 6 is Deep Sub (plan 013 D1).
    ...(record.schema < 6 && { spec: 'deep-sub', build: { class: 'Rogue', tree: 'Subtlety' } }),
    schema: HISTORY_SCHEMA,
  }
  // A pull in another build has the shared keys only.
  if (record.schema >= 8 || old.spec !== 'deep-sub' || !('energy_capped_s' in old.pull)) return old
  const seven = { ...old, ...(record.schema < 7 && toSchema7(old)) }
  return { ...seven, pull: toSchema8(seven) }
}

// Below schema 8 a wait had only its seconds at 4+ CP. The timeline tells those at 5 CP; without one, or
// when its waits are not the stored ones, they stay unknown (plan 015 T05).
function toSchema8({ pull, timeline }: PullRecord): Pull {
  const old = pull as Pull
  const windows = timeline ? readyWindows(timeline as Timeline, deepSub.rules) : []
  const same = windows.length === old.death_mark_waits.length
  return {
    ...old,
    death_mark_waits: old.death_mark_waits.map((w, i) => ({ ...w, ready_5cp_s: same ? round1(aliveTime(windows[i].heldAtCap)) : null })),
  }
}

// Below schema 7 free casts were unknown: none are assumed, so the pull's numbers stay as they were stored.
function toSchema7(record: PullRecord): Pick<PullRecord, 'pull' | 'timeline'> {
  const pull: Pull = { ...(record.pull as Pull), free_casts_s: 0 }
  return { pull, ...(record.timeline && { timeline: { ...(record.timeline as Timeline), free: [] } }) }
}

function toSchema5(record: PullRecord): Pick<PullRecord, 'pull' | 'timeline'> {
  // Below schema 5 add time was unknown: the pull reads as all boss time, so its numbers stay as they
  // were stored (plan 011 D12).
  const old = record.pull as Pull
  const pull: Pull = {
    ...old,
    cast_ids: record.schema < 3 ? null : old.cast_ids,
    boss_s: old.alive_s,
    add_segments: [],
    add_units: [],
    casts_on_boss: Object.fromEntries(Object.keys(old.possible).map((s) => [s, old.casts[s] ?? 0])),
    crippling_only: false,
  }
  return { pull, ...(record.timeline && { timeline: { ...(record.timeline as Timeline), adds: [] } }) }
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
  return (
    fields.every(([k, t]) => typeof o[k] === t && o[k] !== null) &&
    ((o.schema as number) < 6 || (specOf(o) !== undefined && isBuild(o.build))) &&
    (o.timeline === undefined || isTimeline(o.timeline, o.schema as number, specOf(o)?.timelineKeys ?? [])) &&
    (o.zone === undefined || typeof o.zone === 'string') &&
    // Below schema 3 the key is absent; migrate sets it to null.
    ((o.schema as number) < 3 || isCastIds((o.pull as Record<string, unknown>).cast_ids))
  )
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

const isCastIds = (v: unknown) =>
  v === null ||
  (isObject(v) && Object.values(v).every((ids) => isObject(ids) && Object.values(ids).every((n) => typeof n === 'number')))

// Below schema 6 the record names no spec: it is Deep Sub.
function specOf(o: Record<string, unknown>) {
  const id = (o.schema as number) < 6 ? 'deep-sub' : o.spec
  return typeof id === 'string' && Object.hasOwn(specs, id) ? specs[id as keyof typeof specs] : undefined
}

const isBuild = (v: unknown) => v === null || (isObject(v) && typeof v.class === 'string' && typeof v.tree === 'string')

function isTimeline(t: unknown, schema: number, specKeys: string[]): t is object {
  if (typeof t !== 'object' || t === null) return false
  const o = t as Record<string, unknown>
  // Below schema 5 `adds` is absent, and below schema 7 Deep Sub's `free`; migrate sets them.
  const keys = schema < 7 ? specKeys.filter((k) => k !== 'free') : specKeys
  return ['alive', ...keys].every((k) => Array.isArray(o[k])) && (schema < 5 || Array.isArray(o.adds))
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
