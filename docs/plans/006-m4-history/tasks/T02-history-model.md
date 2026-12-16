---
id: T02
title: History records, nights, export and import
status: done
size: M
depends_on: [T01]
---

# T02 — History records, nights, export and import

## Outcome

A pure `src/history.ts` turns a report into stored records, groups records into nights,
rebuilds a night's report, and writes and reads the export file. It is tested on the two
synthetic nights. Nothing touches IndexedDB yet.

## Context files

- `docs/plans/006-m4-history/plan.md`: D1, D2, D3, D7 and the incidental list.
- `src/specs/deep-sub/report.ts`: `Report`, `Pull`.
- `src/specs/deep-sub/findings.ts`: `buildFindings`.
- `src/core/parse.ts`: `Facts.encounters` (`start` in seconds).
- `scripts/test-logs.test.ts`: how a test parses a test log and finds the rogue.
- `scripts/rules.ts`: `loadRules()` for tests.
- `test-logs/night-a.txt`, `test-logs/night-b.txt`: from T01.

## Changes

- `src/history.ts` (new). Pure: no DOM, no IndexedDB, no Preact.
  - `HISTORY_SCHEMA = 1` and `HISTORY_FORMAT = 'forever-log-review/history'`.
  - `interface PullRecord { key: string; schema: number; guid: string; player: string; start: number; savedAt: string; commit: string; pull: Pull }` (D1).
  - `pullKey(guid, start)` returns `${guid}@${new Date(start * 1000).toISOString()}` (D2).
  - `toRecords(report, starts, meta: { savedAt: string; commit: string })`. `starts[i]` is the
    start of `report.pulls[i]`, taken from `facts.encounters[i].start`.
  - `nightOf(start)` returns the `YYYY-MM-DD` UTC date of `start − 6 h`.
  - `nightsOf(records, guid)` returns `{ night, player, records }[]`, newest night first, each
    night's records sorted by `start`.
  - `nightReport(night)` returns a `Report` whose pulls are the records' `pull`s, renumbered
    1…n by start (`Pull.pull` is set; nothing else changes).
  - `exportFile(records, exportedAt)` returns
    `{ format: HISTORY_FORMAT, schema: HISTORY_SCHEMA, exportedAt, pulls: records }` (D7).
  - `parseImport(text)` returns migrated `PullRecord[]`. It throws `HistoryError` with code
    `not-history` (bad JSON or another `format`), `newer-schema` (`schema` above
    `HISTORY_SCHEMA`, on the file or any record) or `bad-record` (a record missing a D1 field).
    One bad record refuses the whole file.
  - `migrate(record)` is the identity at schema 1 and throws `newer-schema` above it (D3).
  - `mergeImport(stored: PullRecord[], incoming: PullRecord[])` returns
    `{ put: PullRecord[]; added: number; replaced: number; kept: number }`. Per key: a new key is
    added; an existing one is replaced only if the incoming record has a higher `schema`, or the
    same `schema` and a later `savedAt`; otherwise it is kept (D7).
- `scripts/history.test.ts` (new). Parses night A and night B, takes `starts` from
  `facts.encounters`, and tests:
  - `pullKey` of night A's first pull equals `Player-1-0000000A@2026-12-07T23:40:` followed by
    the seconds, milliseconds and `Z`.
  - `toRecords` of the same log twice gives the same keys, one record per pull.
  - `nightsOf` over both nights' records gives `['2026-12-14', '2026-12-07']`, and night A holds
    all 3 pulls although one starts after midnight.
  - `buildFindings(nightReport(nightA))` equals `buildFindings` of night A's log report.
  - `parseImport(JSON.stringify(exportFile(records, t)))` deep-equals `records`.
  - `parseImport` throws `not-history` for `{}` and for invalid JSON, `newer-schema` for a file
    with `schema: 2`, and `bad-record` for a record without `pull`.
  - `mergeImport` covers each case: added, replaced by a higher schema, replaced by a later
    `savedAt`, and kept on a tie or an older `savedAt`.
  - Pinned shape: `HISTORY_SCHEMA` is 1, and the sorted top-level keys of a night A `Pull` equal
    a list written out in the test (D3). The test's comment says a change to that list needs a
    schema bump and a migration.

## Verify (agent)

1. `npm run typecheck && npm run lint && npm test` exits 0, and `npm test` lists
   `scripts/history.test.ts`.
2. `grep -nE "indexedDB|document|window|preact" src/history.ts` prints nothing.
3. `grep -rn "history" src/core src/specs` prints nothing (roadmap D4).
4. `grep -n "HISTORY_SCHEMA).toBe(1)\|HISTORY_SCHEMA).toEqual(1)" scripts/history.test.ts`
   prints one hit.
5. `git diff --stat <base> -- src/core src/specs oracle rules` prints nothing.

## Verify (human)

None.

## As built

- `parseImport` refuses a file whose `schema` is not a number as `not-history`.
- A night's `player` is the name on its newest record.

## Verification log

- 2026-12-16 task-verifier vs 3024655: PASS, criteria 1–5. Two test gaps it noted were then
  closed: the re-parse test uses its own `starts`, and the midnight test asserts that pull 3
  starts on 2026-12-08 UTC.
