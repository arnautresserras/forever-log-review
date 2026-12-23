---
id: T04
title: Spec object, findings, score and summary
status: done
size: M
depends_on: [T03]
verifier: default
---

# T04 — Spec object, findings, score and summary

## Outcome

The night summary and History are built from a `Spec` object, with no Deep Sub knowledge of their own.

## Context files

- `src/specs/deep-sub/findings.ts`, `score.ts`, `rules.ts`
- `src/summary.ts`: `views`, `row`, `trendOf`, `scoreRow`, `pullRow`, `section`, `buildSummary`
- `src/history.ts`: `bossNights`, `historyGrid`, `lastNight`, `scoreValue`
- `src/review.ts`: `buildReview`, `nightReview`

## Changes

- New `src/specs/spec.ts`: the `Spec` type (D4). It has `id`, `rules`, `buildReport`, `buildTimelines`, `buildFindings`,
  `scorePull`, the finding kinds with their `evidence` and `trend` views, and the summary's spec content: KPIs, table
  auras and the table's cast spell. T05 adds the card and timeline parts.
- New `src/specs/index.ts`: the registry, `specs` by ID. A spec's own `Pull` type is erased here and nowhere else.
- Shared kinds, with check and summary view, move to `src/specs/shared-findings.ts` for any spec to list:
  `avoidable-death`, `avoidable-hits`, `tank-hit-while-tank-alive`, `low-rank`, `casts-vs-possible`, `add-time`.
- Kind order stays the spec's: it is the order rows and articles appear in.
- The score formula, `bandOf` and `meanScore` become shared and take the item values and skipped items from the spec.
  `scoreItems` and the Crippling rule stay in Deep Sub.
- `summary.ts`, `history.ts` and `review.ts` take a `Spec` where they take `rules` today.
- `migrate` in `history.ts` keeps its Deep Sub keys: every record below schema 5 is Deep Sub.

## Verify (agent)

1. Pages, records and tests are unchanged: `npm test` — exits 0.
2. No golden file was edited: `git status --short test-logs` — prints nothing.
3. The summary words nothing about Deep Sub:
   `grep -niE "death.?mark|rupture|garrote|shank|deadly|energy|crippling|combo|_cp|cp_" src/summary.ts` — no hits.
4. Summary, History and review reach specs only through the shared files:
   `grep -nE "specs/deep-sub" src/summary.ts src/history.ts src/review.ts` — only `import type` lines in
   `src/history.ts`, for `migrate`; no other hits.
5. A second spec works: a test in `scripts/spec.test.ts` builds a summary and a History grid from a stub spec with one
   shared and one own finding, on a pull that has only shared keys — passes in `npm test`.
6. The stored format did not move: `grep -n "HISTORY_SCHEMA = " src/history.ts` — `5`.
7. Types and lint hold: `npm run typecheck && npm run lint` — exits 0.

## Verify (human)

none

## As built

- A spec folder exports a `SpecModule`, whose `rules` is its own JSON. `withEncounters` turns it into the `Spec` that shared
  code takes, so a spec without its encounter tags can't be passed. `src/rules.ts` exports that `spec` already.
- Number and list wording moved from `summary.ts` to `src/format.ts`, because the specs' findings use it too.
- `Tier` and `Band` moved to `src/specs/spec.ts` and `score.ts`; every import follows. `Report` moved to `src/core/shared.ts`.
- Existing tests pass a `Spec` (`loadSpec` in `scripts/rules.ts`) where they passed rules; no assertion changed.

## Verification log

- 2026-12-23 PASS (session model), 1 gap fixed
