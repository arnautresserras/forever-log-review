---
id: T02
title: Review payload and nights, pure
status: done
size: M
depends_on: [T01]
---

# T02 — Review payload and nights, pure

## Outcome

The worker's review payload is built by a pure function that runs in Node, its `starts` line up with
its pulls, it carries the left-out pulls with their start times, and a payload can be split into
nights that match History's.

## Context files

- `src/worker.ts` — `open`, `review`, the `FromWorker` messages.
- `src/history.ts` — `nightOf`, `nightReport`, `toRecords`.
- `src/specs/deep-sub/findings.ts` — `buildFindings`, `Finding.pull`.
- `src/core/unclassified.ts` — `unclassifiedAbilities` (after T01, takes an encounter list).
- `src/core/pull.ts` — `selectPulls`, `LeftOut` (from T01).
- `src/app.tsx` — `save` and the `review` state, to keep them compiling.
- `scripts/nights.test.ts`, `scripts/history.test.ts` — night tests on the synthetic logs.
- `test-logs/merged.txt` — two nights and every left-out reason (from T01).

## Changes

- New `src/review.ts`, which imports no DOM:
  - `buildReview(facts, guid, rules)` returns the worker's review payload: `report`, `timelines`,
    `starts` (one per `report.pulls`, D4), `leftOut` (each `report.left_out` entry plus `start`,
    read from the encounter at its `index`), and `unclassified` keyed by night, each built from
    that night's pulls only. Findings are not built here.
  - `reviewNights(review)` returns `[{night, bosses, pulls}]`, newest first, with `night =
    nightOf(start)` (D5). `bosses` lists the night's encounter names, deduplicated in pull order.
  - `nightReview(review, night, rules)` returns that night's `report` (pulls renumbered 1…n),
    `timelines`, `starts`, `findings` (from `buildFindings` on the sliced report), `unclassified`
    and `leftOut` (entries whose `nightOf(start)` is the night).
- `worker.ts` posts `buildReview(...)`; `open`'s `startedAt` becomes the first reviewed pull's start
  for the picked rogue, or is dropped from `rogues` if the summary now takes it from
  `nightReview`. The worker no longer builds findings.
- `app.tsx` saves with the aligned `starts`, so every night of the file is saved (D6), and builds
  the summary from `nightReview` of the newest night until T03 adds the list.
- Add `src/review.ts` to the Layout list in `CLAUDE.md`.

## Verify (agent)

1. `npm run typecheck` — exits 0.
2. `npm run lint` — exits 0.
3. `npm test` — passes.
4. `npx vitest run --root . -t "review nights"` — includes tests on `test-logs/merged.txt` asserting:
   `reviewNights` returns 2 nights, newest first, 1 pull each; `buildReview(...).starts.length`
   equals `report.pulls.length`; `toRecords` over the payload gives records whose `nightOf(start)`
   values are the same 2 nights; `nightReview` of the older night has pull 1 only and a `leftOut`
   with the four left-out pulls; `nightReview` of the newer night has an empty `leftOut`.
5. `grep -n "buildFindings" src/worker.ts` — no hits.
6. `grep -rnE "from '(preact|\./app|\./night|\./pull)" src/review.ts` — no hits.

## Verify (human)

none

## As built

- The `rogues` message no longer carries `startedAt`; the page title is set from the shown night's
  first pull when the review arrives.

## Verification log

- 2026-12-20 — PASS — all 6 agent criteria met.
