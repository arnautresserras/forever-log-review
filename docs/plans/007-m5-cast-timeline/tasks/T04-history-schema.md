---
id: T04
title: History schema 2 stores the timeline
status: done
size: M
depends_on: [T01, T02, T08]
---

# T04 — History schema 2 stores the timeline

## Outcome

Every reviewed pull is saved with its `Timeline` under `HISTORY_SCHEMA` 2. Schema-1 records, stored or
imported, migrate to schema 2 without a timeline, and the stored timeline shape is pinned by a test.

## Context files

- `docs/plans/007-m5-cast-timeline/plan.md`: D2, D3.
- `src/history.ts`: `PullRecord`, `toRecords`, `migrate`, `isRecord`, `parseImport`, `mergeImport`,
  `nightReport`.
- `src/app.tsx`: `save()` and the `allRecords()` calls.
- `src/worker.ts`: the `review` message with `timelines`, from T01.
- `src/specs/deep-sub/timeline.ts`: `Timeline`, with `energy` from T08.
- `scripts/history.test.ts`: the pinned schema and keys tests.
- `CLAUDE.md`: the `HISTORY_SCHEMA` rule.

## Changes

- `src/history.ts`:
  - `HISTORY_SCHEMA = 2`.
  - `PullRecord` gains `timeline?: Timeline`.
  - `toRecords(report, starts, meta, timelines)` sets `timeline: timelines[i]`.
  - `migrate`: above 2 throws `newer-schema`; schema 1 returns `{ ...record, schema: 2 }` with no
    `timeline`.
  - `isRecord` accepts a record whose `timeline` is absent, or is an object whose `alive`, `casts`,
    `cp`, `auras`, `deadly` and `energy` are arrays. Anything else is `bad-record` (D3).
  - `nightTimelines(night): (Timeline | undefined)[]`, aligned with `nightReport(night).pulls`.
  - The comment over `HISTORY_SCHEMA` names the `Timeline` shape as well as `Pull`'s keys.
- `src/app.tsx`: `save()` passes `msg.timelines`. Each `allRecords()` result goes through
  `map(migrate)` before `setRecords`.
- `CLAUDE.md` Rules: "A change to the top-level keys of `Pull` or to the `Timeline` shape bumps
  `HISTORY_SCHEMA` …".
- `scripts/history.test.ts`:
  - `HISTORY_SCHEMA` is 2.
  - The sorted keys of a night A `Timeline` equal `['alive', 'auras', 'casts', 'cp', 'deadly', 'energy']`,
    with the same "bump and migrate" comment.
  - `migrate` of a schema-1 record gives schema 2 with no `timeline`.
  - `parseImport` of a schema-1 export file succeeds, and every record comes back at schema 2.
  - A record with `timeline: { casts: 1 }` is `bad-record`.
  - Export → import round-trips records that carry timelines.
  - `mergeImport` replaces a stored schema-1 record with an incoming schema-2 one.
  - `nightTimelines(nightA)[i]` deep-equals the `buildTimelines` entry for the same pull.

## Verify (agent)

1. `npm run typecheck && npm run lint && npm test` exits 0.
2. `grep -n "HISTORY_SCHEMA = 2" src/history.ts` prints one hit.
3. `grep -n "Timeline" CLAUDE.md` prints the widened rule.
4. `grep -n "map(migrate)" src/app.tsx` prints a hit for each `allRecords()` call
   (`grep -c "allRecords()" src/app.tsx` gives the count).
5. `git diff <base> -- src/core src/specs oracle` prints nothing.

## Verify (human)

None. The browser upgrade path is checked in T06.

## As built

- `remove()` reads through `.then(allRecords)`, so `grep -c "allRecords()"` gives 3 while
  `map(migrate)` has 4 hits: one per IndexedDB read.
- Stored size on the fixture night: 14 pulls, 201 KiB of JSON, of which timelines 163 KiB; the largest
  pull's timeline is 17 KiB. Well under the 1 MB risk line.

## Verification log

- 2026-12-16, task-verifier, base b8cb7b4: PASS on all 5 criteria.
