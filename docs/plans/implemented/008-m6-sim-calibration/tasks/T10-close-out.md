---
id: T10
title: Close out M6
status: done
size: S
depends_on: [T09]
---

# T10 — Close out M6

## Outcome

The roadmap shows M6 done, with its decisions and open questions brought up to date. HANDOFF defines
the score and the rank finding, CLAUDE.md lists the converter and the score module, and the plan
folder sits in `docs/plans/implemented/`.

## Context files

- `docs/plans/008-m6-sim-calibration/plan.md`: task statuses, Found while working, Changes.
- `docs/plans/008-m6-sim-calibration/reference/calibration.md`.
- `docs/plans/ROADMAP.md`: M6 row, D7, D8, Open questions, Changes.
- `docs/HANDOFF.md`: §5, §7, §9.
- `CLAUDE.md`: Commands, Layout.

## Changes

- `docs/plans/ROADMAP.md`:
  - set the M6 row to `done`, linked to `implemented/008-m6-sim-calibration/`;
  - add `low-rank` to D7's FIX list, along with any threshold T07 changed;
  - add `cast_ids` to D8's stored metrics, to the extent the row lists them;
  - remove the answered M6 open questions (score metrics, sim settings, recapture). Keep the
    per-fight-length question;
  - add a Changes line recording the baseline's capture date, and the fixture night's score range
    and night score.
- `docs/HANDOFF.md`:
  - §5 gains a "Pull score" entry defining D1 and D2 of plan 008;
  - §7 notes that the score's baseline is one sim run, recaptured each Forever patch;
  - §9's "sims" item says that M6 covers sim-backed calibration.
- `CLAUDE.md`:
  - Commands: `npm run test-logs` also converts `test-logs/sim/*.csv`;
  - Layout: `scripts/convert-sim.ts` and `src/specs/deep-sub/score.ts`, one clause each.
- Move `docs/plans/008-m6-sim-calibration/` to `docs/plans/implemented/` file by file (a whole-folder
  `git mv` failed on Windows in plan 007), and fix the relative links.

## Verify (agent)

1. Every task in `docs/plans/implemented/008-m6-sim-calibration/plan.md` other than T10 is `done` or
   `dropped`.
2. `grep -n "| M6 |" docs/plans/ROADMAP.md` shows `done` and `implemented/008-m6-sim-calibration/`.
3. `grep -n "low-rank\|below top rank" docs/plans/ROADMAP.md docs/HANDOFF.md` prints a hit in each
   file.
4. `grep -n "convert-sim\|score.ts" CLAUDE.md` prints both.
5. `test ! -e docs/plans/008-m6-sim-calibration` succeeds.
6. `python <grill-me skill dir>/scripts/check_plan.py docs/plans/ROADMAP.md` reports no errors.
7. `npm run typecheck && npm run lint && npm test && npm run build` exits 0.

## Verify (human)

None.

## As built

- The roadmap held no answered M6 open question to remove; plan 008's planning had already cleared them.
- HANDOFF §5 metric 4 also defines `low-rank`, for criterion 3. CLAUDE.md Layout gains a `src/specs/deep-sub/` line
  to hold the `score.ts` clause.
- D7 also records T07's other rulings (Deadly drop to WATCH, near wait from 2 s, Ghostly Strike lateness removed).

## Verification log

- 2026-12-17 task-verifier: PASS (criteria 1–7). check_plan.py warns that ROADMAP.md is 259 lines against a 250-line budget; not an error.
