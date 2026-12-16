---
id: T08
title: Energy samples in the timeline
status: done
size: S
depends_on: [T01]
---

# T08 — Energy samples in the timeline

## Outcome

Each pull's `Timeline` carries the player's energy samples with each cast's energy cost, and the
D9 check proves that the capped time computed from them equals the report's `energy_capped_s`, on
`test-logs/` (CI) and on the fixture (`npm run oracle`).

## Context files

- `docs/plans/007-m5-cast-timeline/plan.md`: D2, D9.
- `src/specs/deep-sub/timeline.ts`: `Timeline`, `buildTimelines`.
- `src/specs/deep-sub/resources.ts`: the energy samples and the capped rule to copy exactly.
- `src/core/parse.ts`: `Ev` fields `powerTypes`, `curPower`, `powerCost`.
- `scripts/timeline-check.ts`, `scripts/timeline.test.ts`.

## Changes

- `src/specs/deep-sub/timeline.ts`:
  - `Timeline` gains `energy: { t: number; energy: number; cost: number }[]` (D2).
  - `buildTimelines` fills it from the pull's events as `resourceMetrics` samples them: the
    player's `SPELL_CAST_SUCCESS` and `SWING_DAMAGE` whose `powerTypes[0]` is 3 (energy), with
    `energy` = `curPower[0]`. `cost` is `powerCost[0]` on a cast and 0 on a swing. The sample on a
    cast is the energy before paying its cost (HANDOFF.md: a finisher logs `curPower=100|5` with
    `powerCost=25|5`).
  - The comment over `Timeline` says the energy sample is taken before the cost.
- `scripts/timeline-check.ts`: per pull, the sum of `t2 − t1` over consecutive `energy` samples
  that are both `≥ spec.energy_cap` and whose span `overlap`s `alive` is within 0.1 of
  `energy_capped_s`, reported as `energy_capped_s`.
- `scripts/timeline.test.ts`:
  - `times()` includes each `energy` sample's `t`.
  - On `resources.txt` some `energy` sample has `cost > 0`, and every `energy` lies in
    `[0, spec.energy_cap]`.
  - "a broken timeline is named by pull and key" also sets every `energy` sample of
    `resources.txt` to `energy_cap` and expects a `pull 1 energy_capped_s` message.

## Verify (agent)

1. `npm run typecheck && npm run lint && npm test` exits 0. `npx vitest run --root . --reporter=verbose`
   lists a `resources.txt` energy case passing.
2. `npm run oracle` exits 0 and prints `failures 0` on every `timelines` line, the fixture's
   included.
3. `grep -n "energy" src/specs/deep-sub/timeline.ts scripts/timeline-check.ts` shows the field and
   the check.
4. `npm run bench` exits 0 (median ≤3000 ms).
5. `git diff <base> -- oracle package.json package-lock.json src/history.ts` prints nothing.

## Verify (human)

None.

## As built

- `ENERGY` in `src/specs/deep-sub/resources.ts` is exported so `buildTimelines` filters on the same
  constant as `resourceMetrics`.

## Verification log

- 2026-12-16 task-verifier vs HEAD: PASS (5/5; fixture timelines 14 pulls, failures 0; bench median
  956 ms).
