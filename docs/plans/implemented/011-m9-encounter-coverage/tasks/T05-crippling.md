---
id: T05
title: Leave Deadly Poison out of the score on Crippling pulls
status: done
size: S
depends_on: [T04]
---

# T05 — Leave Deadly Poison out of the score on Crippling pulls

## Outcome

A pull played with Crippling Poison on the boss is not marked down for missing Deadly Poison, and its
score panel says why.

## Context files

- `src/specs/deep-sub/score.ts`: `ScoredItem`, `scorePull`.
- `src/card.ts`: `ScoreItemView`, `scoreView`. `src/pull.tsx`: the score group's hover panel.
- `scripts/score.test.ts`, `scripts/score-view.test.ts`.

## Changes

- `scorePull`: when `p.crippling_only`, the `deadly_at_5` item is skipped. The other four items of the
  Uptimes group split its 25 points equally (D6). The skipped item stays in the list, marked
  `skipped: true`, with `of` 0 and `points` 0.
- `scoreView`: a skipped item shows the value "Crippling on", "—" for its points, and no band color.
- Nothing else reads `crippling_only`: `deadly-drop-in-melee` already needs a Deadly drop.

## Verify (agent)

1. `npm run typecheck`, `npm run lint` and `npm test`: all exit 0.
2. A test on `add-swap` asserts that the group's `of` is 25, that four items have `of` 6.25, and that
   `deadly_at_5` is skipped.
3. A test asserts that a pull with `crippling_only` false scores the same as before.
4. Local, on `$F17`, `scorePull` rounds to: pull 4 → 76, pull 5 → 90, pull 6 → 82, pull 7 → 87.

## Verify (human)

- Open the Khalith kill from the 17 December log and hover the Uptimes group. Pass: the Deadly row reads
  "Crippling on" with no points, and the score is 87.

## As built

## Verification log

- 2026-12-22 task-verifier: PASS against 2f756c3, all 4 agent criteria. The panel's markup has no
  automated test; the implementer opened the Khalith kill in Chromium and saw the row, with no console
  errors.
- 2026-12-22 human check: PASS. Arnau approved the Khalith kill's score panel from a screenshot.
