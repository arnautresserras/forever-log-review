---
id: T01
title: Zone name from the log, saved with each pull
status: done
size: M
depends_on: []
---

# T01 — Zone name from the log, saved with each pull

## Outcome

Every reviewed pull carries the instance name its log gave it, in the review payload and in its
saved history record. History is at schema 4, and v3 records and files still load.

## Context files

- `src/core/parse.ts`: `Encounter`, `createParser`, `toEvent` (which drops `ZONE_CHANGE` today).
- `src/core/parse.test.ts`: the parser tests and their inline `LOG`.
- `src/review.ts`: `FileReview`, `buildReview`, `NightReview`, `nightReview`.
- `src/history.ts`: `HISTORY_SCHEMA`, `PullRecord`, `toRecords`, `migrate`, `isRecord`, `parseImport`.
- `src/app.tsx`: `save()` only, the one `toRecords` call in the UI.
- `scripts/testlog.ts`, `scripts/make-test-logs.ts`: the `merged` scenario and the line helpers.
- `scripts/review.test.ts`, `scripts/history.test.ts`: tests to extend.
- `CLAUDE.md`: the `HISTORY_SCHEMA` rule under Rules.

## Changes

- `parse.ts`: `Encounter` gains `zone: string | undefined`. In `line()`, before `toEvent`, a
  `ZONE_CHANGE` line (`ZONE_CHANGE,<id>,"<name>",<difficulty>`) records its name under its id. It
  does not become an event. On `ENCOUNTER_START`, `zone` is the name last recorded under `f[5]`,
  else `undefined` (D1): a later zone change with another id does not clear it. The name is
  unquoted, as encounter names are.
- `review.ts`: `FileReview` and `NightReview` gain `zones: (string | undefined)[]`, one per
  `report.pulls`, aligned with `starts`. `buildReview` fills it from the selected encounters, and
  `nightReview` slices it as it slices `starts`.
- `history.ts`: `HISTORY_SCHEMA = 4`. `PullRecord` gains `zone?: string`. `toRecords` takes
  `zones` after `starts` and sets `zone` only when defined. `migrate` lifts every record below 4
  to schema 4: below 3 it still sets `cast_ids: null`, and it adds no zone. `isRecord` accepts a
  missing `zone` or a string `zone`. Update the comment over `HISTORY_SCHEMA` to name `PullRecord`
  fields too (D2).
- `app.tsx` `save()`: pass `msg.zones` to `toRecords`. No other UI change in this task.
- `scripts/testlog.ts`: add `zoneChange(at, id, name)`, which writes
  `ZONE_CHANGE,<id>,"<name>",0`.
- `scripts/make-test-logs.ts`, `merged` scenario: add `zoneChange(…, 289, 'Scholomance')` after
  the first header, `zoneChange(…, 3052, 'The Barrow Deeps')` after night A's `clock(0, 20, 59)`
  header, and `zoneChange(…, 1, 'Winterspring')` after night B's header. Then run
  `npm run test-logs` and commit the regenerated `test-logs/merged.txt`.
- `CLAUDE.md` Rules: the `HISTORY_SCHEMA` rule also names a change to `PullRecord`'s fields.
- Tests:
  - `parse.test.ts`: an encounter after a matching `ZONE_CHANGE` gets its name. One with no zone
    change gets `undefined`. One after only zone changes with another id gets `undefined`. One
    after a matching zone change and then another id's keeps the matching name.
  - `review.test.ts`: `review.zones` has one entry per start, both raid pulls of `merged.txt` read
    "The Barrow Deeps" (night B through Winterspring), and `nightReview` slices `zones`.
  - `history.test.ts`: records from `toRecords` carry `zone`. A v3 record migrates to schema 4
    with no `zone`. A v3 export file imports. A record with a non-string `zone` is refused. Rename
    the "schema 3 pin" block to schema 4, and keep the `Pull` and `Timeline` key pins unchanged.

## Verify (agent)

1. `npm run typecheck`, `npm run lint` and `npm test`: all exit 0.
2. `grep -n "HISTORY_SCHEMA = 4" src/history.ts`: one hit.
3. `grep -c "ZONE_CHANGE" test-logs/merged.txt`: prints 3.
4. `npx vitest run --root . src/core/parse.test.ts scripts/review.test.ts scripts/history.test.ts`:
   passes, and includes the tests listed under Changes (zone matched, none, other id; zones per
   start and "The Barrow Deeps" on both nights; v3 → 4 migration; v3 file import; bad `zone`
   refused).
5. `npm run oracle` (local, fixture needed): exits 0, then
   `git diff --exit-code -- test-logs/*.oracle.json fixtures` reports no change to any committed
   `.oracle.json`.
6. `git diff <base> -- src/specs/deep-sub/report.ts oracle/`: empty. `Pull` and the oracle are untouched (D1).

## Verify (human)

None.

## As built

- `scripts/score-view.test.ts` also calls `toRecords`; it passes its encounters' zones.

## Verification log

- 2026-12-21 task-verifier: PASS against a18c502, all 6 agent criteria.
