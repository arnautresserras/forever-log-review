import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createParser, findPlayer } from '../src/core/parse.ts'
import {
  exportFile,
  HISTORY_FORMAT,
  HISTORY_SCHEMA,
  HistoryError,
  historyGrid,
  lastNight,
  mergeImport,
  migrate,
  nightReport,
  nightTimelines,
  nightsOf,
  parseImport,
  pullKey,
  toRecords,
  type PullRecord,
} from '../src/history.ts'
import { buildFindings } from '../src/specs/deep-sub/findings.ts'
import { buildReport, type Pull, type Report } from '../src/specs/deep-sub/report.ts'
import { buildTimelines, type Timeline } from '../src/specs/deep-sub/timeline.ts'
import { buildSummary, type Summary } from '../src/summary.ts'
import { loadBeastMasterySpec, loadEnhancementSpec, loadRules, loadSpec } from './rules.ts'

const rules = loadRules()
const spec = loadSpec(rules)
const meta = { savedAt: '2026-12-16T10:00:00.000Z', commit: 'abc1234' }

function review(name: string) {
  const parser = createParser()
  parser.push(readFileSync(`test-logs/${name}.txt`, 'utf8'))
  const facts = parser.finish()
  const guid = findPlayer(facts, 'Testrogue-Realm-EU')
  const report = buildReport(facts, guid, rules)
  const zones = facts.encounters.map((e) => e.zone)
  return { report, starts: facts.encounters.map((e) => e.start), zones, timelines: buildTimelines(facts, guid, rules) }
}

const a = review('night-a')
const b = review('night-b')
const recordsA = toRecords(a.report, a.starts, a.zones, meta, a.timelines, spec.id)
const recordsB = toRecords(b.report, b.starts, b.zones, meta, b.timelines, spec.id)
const all = [...recordsB, ...recordsA]

// A record as stored before schema 6: no spec, no build (plan 013 D1).
function unnamed(r: PullRecord): PullRecord {
  const old: Partial<PullRecord> = { ...r }
  delete old.spec
  delete old.build
  return old as PullRecord
}

// A pull as stored before schema 3, with no cast_ids key.
function withoutCastIds(r: PullRecord) {
  const pull: Partial<PullRecord['pull']> = { ...r.pull }
  delete pull.cast_ids
  return pull as PullRecord['pull']
}

// A record as stored under schema 8: its pull has no item level.
function schema8(r: PullRecord): PullRecord {
  const pull: Partial<PullRecord['pull']> = { ...r.pull }
  delete pull.item_level
  return { ...r, schema: 8, pull: pull as PullRecord['pull'] }
}

// A record as stored under schema 7: its waits have no seconds at 5 CP.
function schema7(record: PullRecord): PullRecord {
  const r = schema8(record)
  const death_mark_waits = (r.pull as Pull).death_mark_waits.map((w) => {
    const old: Partial<typeof w> = { ...w }
    delete old.ready_5cp_s
    return old
  })
  return { ...r, schema: 7, pull: { ...r.pull, death_mark_waits } as PullRecord['pull'] }
}

// A record as stored under schema 6: also no free casts in its pull or timeline.
function schema6(record: PullRecord): PullRecord {
  const r = schema7(record)
  const pull: Partial<Pull> = { ...r.pull }
  delete pull.free_casts_s
  const timeline: Partial<Timeline> = { ...r.timeline }
  delete timeline.free
  return { ...r, schema: 6, pull: pull as PullRecord['pull'], timeline: timeline as PullRecord['timeline'] }
}

// A record as stored under schema 4: also no add time, and no `adds` in its timeline (plan 011 D12).
function schema4(record: PullRecord): PullRecord {
  const r = schema6(record)
  const pull: Partial<Pull> = { ...r.pull }
  for (const k of ['boss_s', 'add_segments', 'add_units', 'casts_on_boss', 'crippling_only'] as const) delete pull[k]
  const timeline: Partial<Timeline> = { ...r.timeline }
  delete timeline.adds
  return { ...unnamed(r), schema: 4, pull: pull as PullRecord['pull'], timeline: timeline as PullRecord['timeline'] }
}

function codeOf(f: () => unknown) {
  try {
    f()
  } catch (e) {
    expect(e).toBeInstanceOf(HistoryError)
    return (e as HistoryError).code
  }
  return undefined
}

describe('records', () => {
  it('keys a pull by guid and UTC start', () => {
    expect(pullKey(a.report.guid, a.starts[0])).toMatch(/^Player-1-0000000A@2026-12-07T23:40:\d\d\.\d{3}Z$/)
  })

  it('gives the same keys for the same log, one record per pull', () => {
    const second = review('night-a')
    const again = toRecords(second.report, second.starts, second.zones, meta, second.timelines, spec.id)
    expect(recordsA).toHaveLength(a.report.pulls.length)
    expect(again.map((r) => r.key)).toEqual(recordsA.map((r) => r.key))
  })

  it('carries each pull\'s zone, and no zone key when the log named none', () => {
    const zones = a.starts.map((_, i) => (i === 0 ? undefined : 'The Barrow Deeps'))
    const got = toRecords(a.report, a.starts, zones, meta, a.timelines, spec.id)
    expect(got[0]).not.toHaveProperty('zone')
    expect(got.slice(1).map((r) => r.zone)).toEqual(['The Barrow Deeps', 'The Barrow Deeps'])
  })
})

describe('nights', () => {
  const nights = nightsOf(all, a.report.guid)
  const nightA = nights.find((n) => n.night === '2026-12-07')!

  it('groups by the 6 h-shifted UTC date, newest first', () => {
    expect(nights.map((n) => n.night)).toEqual(['2026-12-14', '2026-12-07'])
  })

  it('keeps a pull after midnight in its night', () => {
    expect(nightA.records).toHaveLength(3)
    expect(new Date(nightA.records[2].start * 1000).toISOString()).toMatch(/^2026-12-08T00:/)
  })

  it('rebuilds a report whose findings match the log', () => {
    expect(buildFindings(nightReport(nightA) as Report, rules)).toEqual(buildFindings(a.report, rules))
  })

  it('gives back the timeline built from the log, pull by pull', () => {
    const tls = nightTimelines(nightA)
    expect(tls).toHaveLength(a.timelines.length)
    tls.forEach((tl, i) => expect(tl).toEqual(a.timelines[i]))
  })
})

describe('comparison', () => {
  const guid = a.report.guid
  const cells = (row: { cells: { fired: number | null; pulls: number }[] }) => row.cells.map((c) => `${c.fired}/${c.pulls}`)

  it('grids one boss by night, FIX and WATCH kinds only', () => {
    const grid = historyGrid(all, guid, spec)
    expect(grid).toHaveLength(1)
    expect(grid[0].nights).toEqual(['2026-12-07', '2026-12-14'])
    expect(cells(grid[0].rows.find((r) => r.kind === 'dm-wait-near')!)).toEqual(['3/3', '1/3'])
    expect(grid[0].rows.some((r) => r.tier === 'INFO')).toBe(false)
    const tiers = grid[0].rows.map((r) => r.tier)
    expect(tiers.indexOf('WATCH')).toBeGreaterThan(tiers.lastIndexOf('FIX'))
  })

  it('keeps the last 8 nights, newest last', () => {
    const week = 7 * 24 * 3600
    const many = Array.from({ length: 10 }, (_, w) =>
      recordsA.map((r) => ({ ...r, key: `${r.key}#${w}`, start: r.start + w * week })),
    ).flat()
    const nights = historyGrid(many, guid, spec)[0].nights
    expect(nights).toHaveLength(8)
    expect(nights.at(-1)).toBe('2027-02-08')
    expect([...nights].sort()).toEqual(nights)
  })

  it('finds the previous night per boss', () => {
    const prev = lastNight(all, guid, '2026-12-14', spec)
    expect([...prev.values()]).toEqual([expect.objectContaining({ night: '2026-12-07', pulls: 3 })])
    expect([...prev.values()][0].fired['dm-wait-near']).toBe(3)
    expect(lastNight(all, guid, '2026-12-07', spec).size).toBe(0)
  })

  describe('summary last-night cell', () => {
    const nightB = nightsOf(all, guid).find((n) => n.night === '2026-12-14')!
    const report = nightReport(nightB) as Report
    const input = { report, findings: buildFindings(report, rules), unclassified: [], spec, source: () => undefined }
    const withPrev = buildSummary({ ...input, previous: lastNight(all, guid, '2026-12-14', spec) })
    const without = buildSummary(input)
    const rows = (s: Summary) => s.sections.flatMap((sec) => sec.tables.flatMap((t) => t.rows))
    const strip = (s: Summary) => ({
      ...s,
      sections: s.sections.map((sec) => ({
        ...sec,
        lastNight: undefined,
        score: { ...sec.score, last: undefined, delta: undefined },
        tables: sec.tables.map((t) => ({ ...t, rows: t.rows.map((r) => ({ ...r, last: undefined })) })),
      })),
    })

    it('fills last from the previous night', () => {
      expect(rows(withPrev).find((r) => r.kind === 'dm-wait-near')!.last).toBe('3/3')
      expect(withPrev.sections[0].lastNight).toBe('7 Dec')
    })

    it('changes nothing else, and leaves last unset without previous', () => {
      expect(rows(without).every((r) => r.last === undefined)).toBe(true)
      expect(without.sections.every((s) => s.lastNight === undefined)).toBe(true)
      expect(strip(withPrev)).toEqual(strip(without))
    })
  })
})

describe('export and import', () => {
  const t = '2026-12-16T12:00:00.000Z'
  const file = (over: object) => JSON.stringify({ ...exportFile(recordsA, t), ...over })

  it('round-trips records with their timelines', () => {
    expect(recordsA.every((r) => r.timeline !== undefined)).toBe(true)
    expect(parseImport(JSON.stringify(exportFile(recordsA, t)))).toEqual(recordsA)
  })

  it('imports a schema-1 file as schema 9 without timelines or cast IDs', () => {
    const pulls = recordsA.map((r) => ({ ...unnamed(r), schema: 1, timeline: undefined, pull: withoutCastIds(r) }))
    const got = parseImport(file({ schema: 1, pulls }))
    expect(got.map((r) => r.schema)).toEqual(recordsA.map(() => 9))
    expect(got.every((r) => r.timeline === undefined && r.pull.cast_ids === null)).toBe(true)
    const waits = (r: PullRecord) => (r.pull as Pull).death_mark_waits.map((w) => ({ ...w, ready_5cp_s: null }))
    expect(got).toEqual(recordsA.map((r) => ({ ...r, timeline: undefined, pull: { ...r.pull, cast_ids: null, death_mark_waits: waits(r) } })))
  })

  it('imports a schema-3 file as schema 9 with no zone', () => {
    const pulls = recordsA.map((r) => ({ ...unnamed(r), schema: 3 }))
    const got = parseImport(file({ schema: 3, pulls }))
    expect(got).toEqual(recordsA)
    expect(got.every((r) => r.schema === 9 && !('zone' in r))).toBe(true)
  })

  it('imports a schema-4 file as schema 9 with no add time', () => {
    const got = parseImport(file({ schema: 4, pulls: recordsA.map(schema4) }))
    expect(got).toEqual(recordsA)
    expect(got.every((r) => r.pull.add_segments.length === 0 && (r.timeline as Timeline).adds.length === 0)).toBe(true)
  })

  it('imports a schema-5 file as schema 9, Deep Sub and Subtlety, keeping its add time', () => {
    const swap = review('add-swap')
    const now = toRecords(swap.report, swap.starts, swap.zones, meta, swap.timelines, spec.id)
    const got = parseImport(file({ schema: 5, pulls: now.map((r) => ({ ...unnamed(r), schema: 5 })) }))
    expect(got).toEqual(now)
    expect(got[0].pull.add_segments).not.toEqual([])
    expect(got[0]).toMatchObject({ schema: 9, spec: 'deep-sub', build: { class: 'Rogue', tree: 'Subtlety' } })
  })

  it('refuses a schema-6 record with an unknown spec or a malformed build, and takes a null build', () => {
    const bad = [
      { spec: undefined }, { spec: 'fury' }, { spec: 'constructor' }, { spec: 1 },
      { build: undefined }, { build: 'Subtlety' }, { build: {} }, { build: { class: 'Rogue' } }, { build: { class: 'Rogue', tree: 3 } },
    ]
    for (const over of bad) {
      expect(codeOf(() => parseImport(file({ pulls: [recordsA[1], { ...recordsA[0], ...over }] }))), JSON.stringify(over)).toBe('bad-record')
    }
    expect(parseImport(file({ pulls: [{ ...recordsA[0], build: null }] }))[0].build).toBeNull()
  })

  it('refuses a timeline lacking any one of its spec\'s keys or the shared ones', () => {
    for (const key of ['alive', 'adds', ...spec.timelineKeys]) {
      const timeline = { ...recordsA[0].timeline, [key]: undefined }
      expect(codeOf(() => parseImport(file({ pulls: [recordsA[1], { ...recordsA[0], timeline }] }))), key).toBe('bad-record')
    }
  })

  it('refuses a schema-5 record whose timeline has no adds', () => {
    const pulls = [{ ...schema4(recordsA[0]), schema: 5 }]
    expect(codeOf(() => parseImport(file({ pulls })))).toBe('bad-record')
  })

  it('imports a zone and refuses a record whose zone is not a string', () => {
    const named = [{ ...recordsA[0], zone: 'The Barrow Deeps' }]
    expect(parseImport(file({ pulls: named }))[0].zone).toBe('The Barrow Deeps')
    for (const zone of [null, 3052, { name: 'The Barrow Deeps' }]) {
      expect(codeOf(() => parseImport(file({ pulls: [{ ...recordsA[0], zone }] })))).toBe('bad-record')
    }
  })

  it('refuses a record whose timeline is not the stored shape', () => {
    const pulls = [{ ...recordsA[0], timeline: { casts: 1 } }]
    expect(codeOf(() => parseImport(file({ pulls })))).toBe('bad-record')
  })

  it('refuses a schema-3 record whose cast_ids is not null or name → id → count', () => {
    for (const cast_ids of [undefined, 1, { 'Death Mark': 2 }, { 'Death Mark': { 1325758: '2' } }]) {
      const pulls = [{ ...recordsA[0], pull: { ...recordsA[0].pull, cast_ids } }]
      expect(codeOf(() => parseImport(file({ pulls })))).toBe('bad-record')
    }
    const pulls = [{ ...recordsA[0], pull: { ...recordsA[0].pull, cast_ids: null } }]
    expect(parseImport(file({ pulls }))[0].pull.cast_ids).toBeNull()
  })

  it('refuses what is not a history file', () => {
    expect(codeOf(() => parseImport('{}'))).toBe('not-history')
    expect(codeOf(() => parseImport('not json'))).toBe('not-history')
    expect(codeOf(() => parseImport(file({ format: 'other' })))).toBe('not-history')
  })

  it('refuses a newer schema, on the file or a record', () => {
    expect(codeOf(() => parseImport(file({ schema: HISTORY_SCHEMA + 1 })))).toBe('newer-schema')
    const newer = [{ ...recordsA[0], schema: HISTORY_SCHEMA + 1 }]
    expect(codeOf(() => parseImport(file({ pulls: newer })))).toBe('newer-schema')
  })

  it('refuses the whole file for one record without pull', () => {
    const noPull: Partial<PullRecord> = { ...recordsA[1] }
    delete noPull.pull
    const pulls = [recordsA[0], noPull, recordsA[2]]
    expect(codeOf(() => parseImport(file({ pulls, format: HISTORY_FORMAT })))).toBe('bad-record')
  })
})

describe('mergeImport', () => {
  const stored = recordsA[0]
  const later = '2026-12-17T10:00:00.000Z'
  const earlier = '2026-12-15T10:00:00.000Z'
  const merge = (incoming: PullRecord) => mergeImport([stored], [incoming])

  it('adds a new key', () => {
    const r = mergeImport([stored], [recordsA[1]])
    expect(r).toEqual({ put: [recordsA[1]], added: 1, replaced: 0, kept: 0 })
  })

  it('replaces on a higher schema, even with an older savedAt', () => {
    const incoming = { ...stored, schema: stored.schema + 1, savedAt: earlier }
    expect(merge(incoming)).toEqual({ put: [incoming], added: 0, replaced: 1, kept: 0 })
  })

  it('replaces on the same schema and a later savedAt', () => {
    const incoming = { ...stored, savedAt: later }
    expect(merge(incoming)).toEqual({ put: [incoming], added: 0, replaced: 1, kept: 0 })
  })

  it('replaces a stored schema-1 record with a current one', () => {
    const old = { ...unnamed(stored), schema: 1, timeline: undefined }
    expect(mergeImport([old], [stored])).toEqual({ put: [stored], added: 0, replaced: 1, kept: 0 })
  })

  it('keeps the stored record on a tie or an older savedAt', () => {
    expect(merge({ ...stored })).toEqual({ put: [], added: 0, replaced: 0, kept: 1 })
    expect(merge({ ...stored, savedAt: earlier })).toEqual({ put: [], added: 0, replaced: 0, kept: 1 })
  })
})

describe('schema 9 pin', () => {
  // A change to these lists changes the stored record shape (plan 006 D3, plan 007 D3): bump
  // HISTORY_SCHEMA, add a migration in src/history.ts, then update the list.
  it('pins the keys of Timeline', () => {
    expect(Object.keys(a.timelines[0]!).sort()).toEqual(['adds', 'alive', 'auras', 'casts', 'cp', 'deadly', 'energy', 'free'])
    expect([...spec.timelineKeys, 'adds', 'alive'].sort()).toEqual(Object.keys(a.timelines[0]!).sort())
  })

  it('migrates a schema-1 record to schema 9 with no timeline and null cast IDs', () => {
    const old: PullRecord = { ...unnamed(recordsA[0]), schema: 1, pull: withoutCastIds(recordsA[0]) }
    delete old.timeline
    const got = migrate(old)
    expect(got.schema).toBe(9)
    expect(got).not.toHaveProperty('timeline')
    expect(got.pull.cast_ids).toBeNull()
  })

  it('migrates a schema-3 record to schema 9 with no zone, changing nothing else', () => {
    const got = migrate({ ...unnamed(recordsA[0]), schema: 3 })
    expect(got).toEqual({ ...recordsA[0], schema: 9 })
    expect(got).not.toHaveProperty('zone')
  })

  it('migrates a schema-2 record to schema 9 with null cast IDs, keeping its timeline', () => {
    const old: PullRecord = { ...unnamed(recordsA[0]), schema: 2, pull: withoutCastIds(recordsA[0]) }
    const got = migrate(old)
    expect(got.schema).toBe(9)
    expect(got.pull.cast_ids === null).toBe(true)
    expect(got.timeline).toEqual(recordsA[0].timeline)
    expect({ ...got.pull, cast_ids: undefined }).toEqual({ ...recordsA[0].pull, cast_ids: undefined })
  })

  it('migrates a schema-4 pull with add time, keeping every stored number', () => {
    // Stored before add time existed: whatever the old code measured is what stays.
    const swap = review('add-swap')
    const now = toRecords(swap.report, swap.starts, swap.zones, meta, swap.timelines, spec.id)[0]
    const old = schema4(now)
    const got = migrate(old)
    expect(got.schema).toBe(9)
    expect(got.pull).toEqual({
      ...old.pull,
      boss_s: 40,
      add_segments: [],
      add_units: [],
      casts_on_boss: { 'Death Mark': 2, Shank: 2, 'Ghostly Strike': 0 },
      crippling_only: false,
      free_casts_s: 0,
      item_level: null,
      // On adds or not, the whole wait: the old code did not know add time.
      death_mark_waits: [{ ...(old.pull as Pull).death_mark_waits[0], ready_5cp_s: 12 }],
    })
    expect(got.timeline).toEqual({ ...old.timeline, adds: [], free: [] })
  })

  it('migrates a schema-6 pull with no free casts, keeping every stored number', () => {
    const free = review('free-casts')
    const now = toRecords(free.report, free.starts, free.zones, meta, free.timelines, spec.id)[0]
    const old = schema6(now)
    expect(migrate(old)).toEqual({ ...now, pull: { ...now.pull, free_casts_s: 0 }, timeline: { ...now.timeline, free: [] } })
    expect(parseImport(JSON.stringify(exportFile([old], meta.savedAt)))).toEqual([migrate(old)])
  })

  it('migrates a schema-6 pull of another spec or build by its schema alone', () => {
    const shared: Partial<Pull> = { ...recordsA[0].pull }
    delete shared.free_casts_s
    delete shared.energy_capped_s
    const other = { ...recordsA[0], schema: 6, pull: shared as PullRecord['pull'], timeline: undefined }
    expect(migrate(other)).toEqual({ ...other, schema: 9 })
    expect(migrate({ ...recordsA[0], schema: 6, spec: 'enhancement' })).toEqual({ ...recordsA[0], spec: 'enhancement' })
  })

  it('migrates a schema-7 pull with a timeline, filling the seconds at 5 CP from it', () => {
    const dm = review('dm-ready-cp')
    const now = toRecords(dm.report, dm.starts, dm.zones, meta, dm.timelines, spec.id)[0]
    expect((now.pull as Pull).death_mark_waits.some((w) => w.ready_5cp_s !== w.ready_4cp_s)).toBe(true)
    expect(migrate(schema7(now))).toEqual(now)
    expect(parseImport(JSON.stringify(exportFile([schema7(now)], meta.savedAt)))).toEqual([now])
  })

  it('migrates a schema-7 pull without a timeline, whose 3 s hold is a WATCH', () => {
    const old = schema7(recordsA[0])
    delete old.timeline
    const pull = old.pull as Pull
    pull.death_mark_waits = [{ ...pull.death_mark_waits[0], ready_4cp_s: 3 }]
    const got = migrate(old)
    expect(got).not.toHaveProperty('timeline')
    expect((got.pull as Pull).death_mark_waits[0]).toMatchObject({ ready_4cp_s: 3, ready_5cp_s: null })
    const report = nightReport(nightsOf([got], got.guid)[0]) as Report
    const raised = buildFindings(report, rules).filter((f) => f.kind.startsWith('dm-wait'))
    expect(raised).toMatchObject([{ kind: 'dm-wait-near', tier: 'WATCH', count: 1 }])
  })

  it('leaves the seconds at 5 CP unknown when the timeline has other waits than the pull', () => {
    const old = schema7(recordsA[0])
    const got = migrate({ ...old, timeline: { ...(old.timeline as Timeline), casts: [] } })
    expect((got.pull as Pull).death_mark_waits.map((w) => w.ready_5cp_s)).toEqual((old.pull as Pull).death_mark_waits.map(() => null))
  })

  it.each([
    ['deep-sub', loadSpec(), 'basic', 'Testrogue-Realm-EU'],
    ['enhancement', loadEnhancementSpec(), 'enhancement/other-build', 'Testshaman-Realm-EU'],
    ['beast-mastery', loadBeastMasterySpec(), 'beast-mastery/other-build', 'Testhunter-Realm-EU'],
  ])('migrates a schema-8 %s pull in any build with no item level, changing nothing else', (id, s, name, player) => {
    const parser = createParser()
    parser.push(readFileSync(`test-logs/${name}.txt`, 'utf8'))
    const facts = parser.finish()
    const guid = findPlayer(facts, player)
    const report = s.buildReport(facts, guid, s.rules)
    const now = toRecords(report, facts.encounters.map((e) => e.start), [], meta, s.buildTimelines(facts, guid, s.rules), id)
    expect(now.length).toBeGreaterThan(0)
    for (const r of now) {
      const want = { ...r, pull: { ...r.pull, item_level: null } }
      expect(migrate(schema8(r))).toEqual(want)
      expect(parseImport(JSON.stringify(exportFile([schema8(r)], meta.savedAt)))).toEqual([want])
    }
  })

  it('keeps the unknown seconds at 5 CP of a schema-8 pull', () => {
    const waits = (recordsA[0].pull as Pull).death_mark_waits.map((w) => ({ ...w, ready_5cp_s: null }))
    const old = schema8({ ...recordsA[0], pull: { ...recordsA[0].pull, death_mark_waits: waits } as PullRecord['pull'] })
    expect((migrate(old).pull as Pull).death_mark_waits).toEqual(waits)
  })

  it('pins the keys of Pull and of its Death Mark waits', () => {
    expect(HISTORY_SCHEMA).toBe(9)
    expect(Object.keys((a.report.pulls[0] as Pull).death_mark_waits[0]).sort()).toEqual([
      'casts_while_ready', 'cp_when_ready', 'ready_4cp_s', 'ready_5cp_s', 'rupture_while_ready', 'wait_s',
    ])
    expect(Object.keys(a.report.pulls[0]).sort()).toEqual([
      'add_segments',
      'add_units',
      'alive_s',
      'alive_segments',
      'avoidable_hits',
      'boss_dps_alive',
      'boss_s',
      'cast_ids',
      'casts',
      'casts_on_boss',
      'cp_check',
      'cp_wasted',
      'crippling_only',
      'damage_share',
      'deadly',
      'death_mark_bleed_ctx',
      'death_mark_waits',
      'deaths',
      'died_at_s',
      'duration_s',
      'encounter',
      'encounter_id',
      'energy_capped_s',
      'energy_wasted',
      'finisher_cp',
      'first_death_mark_s',
      'free_casts_s',
      'item_level',
      'kill',
      'lateness_s',
      'possible',
      'pull',
      'raid_rank',
      'tank_hits',
      'uptime_pct',
    ])
  })
})
