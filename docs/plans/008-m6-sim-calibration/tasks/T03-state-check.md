---
id: T03
title: State check against the sim's CP and energy
status: done
size: S
depends_on: [T02]
---

# T03 — State check against the sim's CP and energy

## Outcome

A CI test shows that the rebuilt CP equals the sim's own logged CP after every change, and that
every energy sample equals the sim's running energy at that moment, on the converted sim log.

## Context files

- `docs/plans/008-m6-sim-calibration/plan.md`: D6, Risks (a CP mechanic the rebuild lacks).
- `test-logs/sim/deep-sub-baseline.csv`, `test-logs/sim-deep-sub.txt`.
- `src/specs/deep-sub/timeline.ts`: `buildTimelines`, the `cp` and `energy` series.
- `src/specs/deep-sub/cp.ts`: `cpWalk`, the rebuild rules.
- `scripts/timeline.test.ts`: how a test log is parsed and timelines are built in a test.

## Changes

- New `scripts/sim-state.test.ts`:
  - It reads every `Gained|Spent N combo points … (a --> b)` line and every `… energy … (a --> b)`
    line from the csv, with its time from `ENCOUNTER_START`.
  - **CP:** at each sim time with a CP line, the last sim `b` at that time equals the timeline's
    `cp` value at that time (the last step at or before it). This includes the −2 s Premeditation
    carried into the pull.
  - **Energy:** each timeline `energy` sample equals the sim's running energy just before that
    event, which is the `a` of the cast's `Spent … energy` line, or the last `b` before a swing.
  - The test asserts it compared at least 120 CP points and at least 100 energy samples, so it
    cannot pass on an empty series.
- If the CP half fails, follow the plan's risk row: fix the oracle's rebuild first, then `cp.ts`,
  and log the cause in plan.md Found while working. Do not loosen the test.

## Verify (agent)

1. `npx vitest run --root . --reporter=verbose scripts/sim-state.test.ts` passes, with a CP case
   and an energy case listed.
2. `grep -nE "toBeGreaterThanOrEqual[(](120|100)[)]" scripts/sim-state.test.ts` prints two hits.
3. `npm run oracle -- --strict` exits 0.
4. `npm run typecheck && npm run lint && npm test` exits 0.

## Verify (human)

None.

## As built

- The sim log has 125 CP lines at only 100 distinct times, so a per-time check reaches 101 points. The CP half
  also matches each sim `a --> b` to a rebuild step at the same time, in log order; the 120 floor counts those.
- `scripts/convert-sim.ts` exports `SPELLS` and `ITEMS`, so the test can tell `cast` Casting lines from procs.

## Verification log

- 2026-12-17 task-verifier: PASS (criteria 1–4). Afterwards, a cast with a cost but no `Spent … energy` line
  was made to fail the test instead of expecting `null`; test, typecheck and lint re-run green.
