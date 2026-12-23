---
id: T08
title: Build per pull and history schema 6
status: done
size: M
depends_on: [T05]
verifier: opus
---

# T08 — Build per pull and history schema 6

## Outcome

Every stored pull names its spec and build, older history becomes Deep Sub, and a pull in another build never reaches a
finding, a score or a trend.

## Context files

- `src/history.ts`
- `src/review.ts`: `buildReview`, `nightReview`
- `src/core/build.ts`: `pullBuilds`; `src/core/shared.ts`: `Report`
- `src/specs/deep-sub/report.ts`: `buildReport`; `timeline.ts`: `buildTimelines`; `src/specs/spec.ts`: `SpecModule`
- `src/summary.ts`: `section`, `scoreRow`, `buildSummary`; `src/card.ts`: `buildCard`; `src/specs/score.ts`: `meanScore`
- `scripts/history.test.ts`: the migration cases; `scripts/compare.test.ts`: `builds`

## Changes

- `Report` gains `builds` (D10), aligned with `pulls`; `nightReview` and `nightReport` keep them aligned. One helper returns
  the pulls in the spec's own build.
- Deep Sub: a pull in another build gets the shared keys only and no timeline, as the oracle (D3).
- Use the helper for findings, scores, trends, KPIs except the pull counts, `lastNight` and `historyGrid` (D12). A boss
  night with only other-build pulls is skipped by both, so "last night" is the last one played in the spec.
- `buildCard` returns undefined for an other-build pull. Previous, next and "3 of 10" go over own-build pulls; pull numbers
  stay the night's.
- Schema 6 (D1, **not reversible**): `PullRecord` gains `spec` (the spec's ID) and `build` (`{class, tree}` or null).
  `migrate` gives an older record `deep-sub` and `{Rogue, Subtlety}`, after the existing steps.
- Import: `SpecModule` gains the names of its stored timeline's array keys. A schema 6 record is checked by its own spec's
  keys; an unknown spec ID or a malformed build is `bad-record`. `alive` and `adds` are checked for every spec.
- `*.records.json` goldens: update them for schema 6 only.

## Verify (agent)

1. Old history survives: tests that schema 1, 3, 4 and 5 files import as schema 6 with `spec` `deep-sub` and build
   Subtlety, every other field as before.
2. Bad imports are refused whole: tests for an unknown spec, a missing build, a timeline lacking one of its spec's keys,
   and a schema 7 file; each throws and nothing is stored.
3. A round trip holds: a test that export then import returns equal records, one of them an other-build pull with no
   timeline.
4. Another build never counts: a test with a Combat pull among Subtlety ones — the score, findings, trends, Alive, Died,
   `lastNight` and `historyGrid` equal those of the same night without it; the pull and wipe counts include it.
5. A night of only other-build pulls has a summary with no score, and throws nothing: a test.
6. Deep Sub looks the same: `git diff --stat test-logs/golden` — only `*.records.json`; in them only `schema`, `spec` and
   `build` differ.
7. `npm run oracle -- --strict`, `npm test`, `npm run typecheck`, `npm run lint` — each exits 0.

## Verify (human)

- None.

## As built

- Until T11, an other-build pull has no row in the pull table, and a boss with only such pulls shows its tables at 0 pulls.
- The Combat pull in the tests is `night-a` with its talents swapped in memory: a new log would have added HTML goldens.

## Verification log

- 2026-12-23 PASS (opus), 0 gaps fixed
