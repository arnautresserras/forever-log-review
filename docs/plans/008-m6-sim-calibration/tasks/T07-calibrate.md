---
id: T07
title: Capture the baseline and calibrate
status: todo
size: M
depends_on: [T03, T04, T05]
---

# T07 — Capture the baseline and calibrate

## Outcome

The committed baseline is Arnau's own ~180 s run. `reference/calibration.md` sets every D7
threshold and score item against it, with Arnau's ruling on each row, and `rules.json` holds those
rulings with `captured.provisional` set to false.

## Context files

- `docs/plans/008-m6-sim-calibration/plan.md`: D2, D4, D11, Risks.
- `src/specs/deep-sub/rules.json`: `findings`, `score`, `top_rank`.
- `scripts/convert-sim.ts`: the spell table.
- `test-logs/sim-deep-sub.oracle.json`.
- `docs/plans/ROADMAP.md`: D7, D14.

## Changes

- **Arnau** runs WoWSims with his current gear and talents: one Patchwerk-style target, about
  180 s, logging on. He exports the log and records the date, length, gear and talent string.
- Replace `test-logs/sim/deep-sub-baseline.csv` with it. Run `npm run test-logs` and
  `npm run oracle`. For each spell ID the converter rejects, add a table row (`cast` or `proc`).
  A new `cast` also goes into `top_rank`. Re-run T03's test; a CP failure follows the plan's risk
  row.
- Update every `score` baseline from the drift test's printed values, and `captured` from Arnau's
  notes.
- A scratch script, not committed, prints each fixture pull's item values and `alive_s`.
- Write `docs/plans/008-m6-sim-calibration/reference/calibration.md` with three tables:
  1. **D7 thresholds:** each finding threshold, the baseline's value of that metric, and whether
     they disagree. An example is `bleed-uptime` 90% against the sim's Rupture uptime. Leave a
     column for Arnau's ruling (roadmap D14).
  2. **Score items:** baseline, proposed zero, and the fixture pulls' min, median and max, with the
     points each would earn. Leave a column for Arnau's zero.
  3. **min_alive_s:** the fixture pulls' alive times and the proposed minimum.
- Arnau rules on every row. Apply the rulings to `rules.json`: thresholds, zeros and
  `min_alive_s`, with `captured.provisional: false`. Each sim/guide disagreement he rules on gets
  one line in a new `rules.json` `sim_rulings` list (roadmap D14).

## Verify (agent)

1. `node -e "const r=require('./src/specs/deep-sub/rules.json');console.log(r.score.captured.provisional,r.score.captured.length_s>=150,Array.isArray(r.sim_rulings))"`
   prints `false true true`.
2. `git diff <base> --stat -- test-logs/sim/deep-sub-baseline.csv` shows the file changed from the
   T02 sample.
3. `grep -c "^|" docs/plans/008-m6-sim-calibration/reference/calibration.md` prints at least 20,
   and no ruling cell is empty: `grep -nE "\|\s*\|\s*$" docs/plans/008-m6-sim-calibration/reference/calibration.md`
   prints nothing.
4. `npm run oracle -- --strict` exits 0.
5. `npm run typecheck && npm run lint && npm test` exits 0, including T03's state check and T04's
   and T05's drift tests.

## Verify (human)

- Arnau reads `calibration.md`. Pass: every row has his ruling, and the scores of the fixture pulls
  in table 2 rank the pulls the way he remembers them, best to worst.

## As built

## Verification log
